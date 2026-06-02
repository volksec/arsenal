"""
Recon pipeline for PentestArsenal Backend.
Orchestrates external security tools in a defined sequence.
All tools are checked for availability before execution.
"""
from __future__ import annotations

import asyncio
import logging
import os
import re
import shutil
from datetime import datetime, timezone
from typing import Any, Callable, Coroutine, Optional

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Inject tool directories into PATH at import time so shutil.which() finds them
# ---------------------------------------------------------------------------
def _inject_tool_paths() -> None:
    extra = []
    # Go-installed tools (~\go\bin or $GOPATH/bin)
    for candidate in [
        os.path.expanduser("~/go/bin"),
        os.path.join(os.environ.get("GOPATH", ""), "bin"),
        os.path.join(os.environ.get("USERPROFILE", ""), "go", "bin"),
    ]:
        if candidate and os.path.isdir(candidate):
            extra.append(candidate)
    # Nmap on Windows
    for candidate in [
        r"C:\Program Files (x86)\Nmap",
        r"C:\Program Files\Nmap",
    ]:
        if os.path.isdir(candidate):
            extra.append(candidate)
    if extra:
        current = os.environ.get("PATH", "")
        additions = [p for p in extra if p not in current]
        if additions:
            os.environ["PATH"] = os.pathsep.join(additions) + os.pathsep + current
            logger.debug("Injected tool paths: %s", additions)

_inject_tool_paths()

# ---------------------------------------------------------------------------
# Pipeline configuration
# ---------------------------------------------------------------------------

PIPELINE_STEPS = [
    "subdomain_enum",
    "dns_probe",
    "http_probe",
    "screenshot",
    "web_discovery",
    "port_scan_nmap",
    "subdomain_takeover",
    "js_secret_finder",
    "cloud_asset_discovery",
    "vuln_scan_nuclei",
    "vuln_scan_nikto",
]

STEP_WEIGHTS: dict[str, int] = {
    "subdomain_enum": 14,
    "dns_probe": 9,
    "http_probe": 13,
    "screenshot": 9,
    "web_discovery": 9,
    "port_scan_nmap": 13,
    "subdomain_takeover": 8,
    "js_secret_finder": 8,
    "cloud_asset_discovery": 7,
    "vuln_scan_nuclei": 15,
    "vuln_scan_nikto": 10,
}


# ---------------------------------------------------------------------------
# Helper: run an external tool as subprocess
# ---------------------------------------------------------------------------


async def run_tool(
    cmd: list[str],
    cwd: str,
    timeout: int,
    log_fn: Callable[[str, str], None],
    cancel_flag: dict[str, bool],
    job_id: str = "",
) -> tuple[int, str, str]:
    """
    Run *cmd* as a subprocess, streaming stdout line-by-line to *log_fn*.
    Returns (returncode, full_stdout, full_stderr).
    Respects cancel_flag[job_id].
    """
    stdout_lines: list[str] = []
    stderr_lines: list[str] = []

    log_fn(f"Running: {' '.join(cmd)}", "DEBUG")

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=cwd,
        )

        async def read_stream(stream: asyncio.StreamReader, buf: list[str], level: str) -> None:
            while True:
                if cancel_flag.get(job_id):
                    break
                try:
                    line_bytes = await asyncio.wait_for(stream.readline(), timeout=1.0)
                except asyncio.TimeoutError:
                    continue
                if not line_bytes:
                    break
                line = line_bytes.decode("utf-8", errors="replace").rstrip()
                buf.append(line)
                if line:
                    log_fn(line, level)

        stdout_task = asyncio.create_task(read_stream(proc.stdout, stdout_lines, "DEBUG"))
        stderr_task = asyncio.create_task(read_stream(proc.stderr, stderr_lines, "WARNING"))

        deadline = asyncio.get_event_loop().time() + timeout
        while True:
            if cancel_flag.get(job_id):
                proc.terminate()
                try:
                    await asyncio.wait_for(proc.wait(), timeout=5.0)
                except asyncio.TimeoutError:
                    proc.kill()
                break
            remaining = deadline - asyncio.get_event_loop().time()
            if remaining <= 0:
                log_fn(f"Tool timed out after {timeout}s", "WARNING")
                proc.terminate()
                try:
                    await asyncio.wait_for(proc.wait(), timeout=5.0)
                except asyncio.TimeoutError:
                    proc.kill()
                break
            try:
                await asyncio.wait_for(proc.wait(), timeout=min(remaining, 2.0))
                break
            except asyncio.TimeoutError:
                continue

        await asyncio.gather(stdout_task, stderr_task, return_exceptions=True)
        rc = proc.returncode if proc.returncode is not None else -1
        return rc, "\n".join(stdout_lines), "\n".join(stderr_lines)

    except FileNotFoundError:
        log_fn(f"Tool not found: {cmd[0]}", "ERROR")
        return -1, "", f"Tool not found: {cmd[0]}"
    except Exception as exc:
        log_fn(f"run_tool error: {exc}", "ERROR")
        return -1, "", str(exc)


# ---------------------------------------------------------------------------
# Helpers: file utilities
# ---------------------------------------------------------------------------


def _read_lines(path: str) -> list[str]:
    if not os.path.exists(path):
        return []
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return [l.rstrip() for l in f if l.strip()]


def _write_lines(path: str, lines: list[str]) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + ("\n" if lines else ""))


def _tool(name: str) -> Optional[str]:
    return shutil.which(name)


# ---------------------------------------------------------------------------
# Step: subdomain_enum
# ---------------------------------------------------------------------------


async def run_subdomain_enum(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    all_subs: set[str] = set()

    async def _run_sub_tool(name: str, cmd: list[str], output_file: str) -> None:
        if not _tool(cmd[0]):
            log_fn(f"[subdomain_enum] {name} not found, skipping", "WARNING")
            return
        rc, stdout, _ = await run_tool(cmd, outdir, 600, log_fn, cancel_flag, job_id)
        if rc == 0 and os.path.exists(output_file):
            lines = _read_lines(output_file)
            all_subs.update(lines)
            log_fn(f"[subdomain_enum] {name}: {len(lines)} subdomains", "INFO")
        elif stdout.strip():
            # Some tools write to stdout instead of file
            lines = [l for l in stdout.splitlines() if l.strip()]
            all_subs.update(lines)
            log_fn(f"[subdomain_enum] {name} (stdout): {len(lines)} subdomains", "INFO")

    # subfinder
    sf_out = os.path.join(outdir, "subs_subfinder.txt")
    await _run_sub_tool(
        "subfinder",
        ["subfinder", "-d", target, "-o", sf_out, "-silent", "-duc"],
        sf_out,
    )
    if cancel_flag.get(job_id):
        return {"subdomains": 0}

    # amass (passive)
    am_out = os.path.join(outdir, "subs_amass.txt")
    await _run_sub_tool(
        "amass",
        ["amass", "enum", "-passive", "-d", target, "-o", am_out],
        am_out,
    )
    if cancel_flag.get(job_id):
        return {"subdomains": 0}

    # assetfinder
    af_out = os.path.join(outdir, "subs_assetfinder.txt")
    if _tool("assetfinder"):
        try:
            proc = await asyncio.create_subprocess_exec(
                "assetfinder", "--subs-only", target,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
                cwd=outdir,
            )
            stdout_bytes, _ = await asyncio.wait_for(proc.communicate(), timeout=300)
            lines = [l for l in stdout_bytes.decode("utf-8", errors="replace").splitlines() if l.strip()]
            _write_lines(af_out, lines)
            all_subs.update(lines)
            log_fn(f"[subdomain_enum] assetfinder: {len(lines)} subdomains", "INFO")
        except asyncio.TimeoutError:
            log_fn("[subdomain_enum] assetfinder timed out", "WARNING")
        except Exception as exc:
            log_fn(f"[subdomain_enum] assetfinder error: {exc}", "WARNING")
    else:
        log_fn("[subdomain_enum] assetfinder not found, skipping", "WARNING")

    if cancel_flag.get(job_id):
        return {"subdomains": 0}

    # findomain
    fd_out = os.path.join(outdir, "subs_findomain.txt")
    await _run_sub_tool(
        "findomain",
        ["findomain", "-t", target, "-u", fd_out],
        fd_out,
    )

    # Merge and deduplicate
    merged = os.path.join(outdir, "subdomains.txt")
    # Filter valid-looking hostnames
    clean = sorted({s.lower().strip() for s in all_subs if s.strip() and "." in s})
    _write_lines(merged, clean)
    log_fn(f"[subdomain_enum] Total unique subdomains: {len(clean)}", "INFO")

    return {"subdomains": len(clean)}


# ---------------------------------------------------------------------------
# Step: dns_probe
# ---------------------------------------------------------------------------


async def run_dns_probe(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    subs_file = os.path.join(outdir, "subdomains.txt")
    resolved_file = os.path.join(outdir, "resolved.txt")

    if not os.path.exists(subs_file) or not _read_lines(subs_file):
        log_fn("[dns_probe] No subdomains file found, creating minimal set", "WARNING")
        _write_lines(subs_file, [target, f"www.{target}"])

    if _tool("dnsx"):
        # Write to a temp file first, then strip ANSI + keep only hostnames
        resolved_raw = resolved_file + ".raw"
        rc, stdout, stderr = await run_tool(
            ["dnsx", "-l", subs_file, "-o", resolved_raw, "-silent", "-nc"],
            outdir,
            600,
            log_fn,
            cancel_flag,
            job_id,
        )
        if os.path.exists(resolved_raw):
            ansi_escape = re.compile(r'\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])')
            raw_lines = _read_lines(resolved_raw)
            # dnsx output lines: "hostname" or "hostname [A] [ip]" — take first field
            clean = []
            for line in raw_lines:
                line = ansi_escape.sub('', line).strip()
                if line:
                    host = line.split()[0].rstrip('.')
                    if host and '.' in host:
                        clean.append(host)
            _write_lines(resolved_file, sorted(set(clean)))
            try:
                os.remove(resolved_raw)
            except Exception:
                pass
        if rc == 0 or os.path.exists(resolved_file):
            resolved = _read_lines(resolved_file)
            log_fn(f"[dns_probe] dnsx resolved {len(resolved)} hosts", "INFO")
            return {"resolved": len(resolved)}
    else:
        log_fn("[dns_probe] dnsx not found, using fallback dig/ping", "WARNING")

    # Fallback: try dig/nslookup per subdomain
    subs = _read_lines(subs_file)
    resolved: list[str] = []
    for sub in subs[:500]:  # cap for safety
        if cancel_flag.get(job_id):
            break
        dig_bin = _tool("dig") or _tool("nslookup")
        if dig_bin:
            try:
                proc = await asyncio.create_subprocess_exec(
                    dig_bin, "+short", sub,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL,
                )
                out_bytes, _ = await asyncio.wait_for(proc.communicate(), timeout=10)
                if out_bytes.decode("utf-8", errors="replace").strip():
                    resolved.append(sub)
            except Exception:
                pass
        else:
            # Last resort: just pass subdomains through as resolved
            resolved.append(sub)

    _write_lines(resolved_file, resolved)
    log_fn(f"[dns_probe] Fallback resolved {len(resolved)} hosts", "INFO")
    return {"resolved": len(resolved)}


# ---------------------------------------------------------------------------
# Step: http_probe
# ---------------------------------------------------------------------------


async def run_http_probe(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    resolved_file = os.path.join(outdir, "resolved.txt")
    httpx_file = os.path.join(outdir, "httpx.txt")

    if not os.path.exists(resolved_file) or not _read_lines(resolved_file):
        log_fn("[http_probe] No resolved.txt, using target directly", "WARNING")
        _write_lines(resolved_file, [target, f"www.{target}"])

    if not _tool("httpx"):
        log_fn("[http_probe] httpx not found, skipping", "WARNING")
        # Fallback: copy resolved to httpx.txt with http:// prefix
        hosts = _read_lines(resolved_file)
        http_hosts = [f"http://{h}" if not h.startswith("http") else h for h in hosts]
        _write_lines(httpx_file, http_hosts)
        return {"live_hosts": len(http_hosts)}

    rc, stdout, stderr = await run_tool(
        [
            "httpx",
            "-l", resolved_file,
            "-o", httpx_file,
            "-title",
            "-td",              # tech-detect (short form, more reliable)
            "-sc",              # status-code (short form)
            "-silent",
            "-nc",              # no color — prevent ANSI codes in output file
            "-fr",              # follow-redirects (short form)
            "-timeout", "10",
            "-duc",             # disable update check
        ],
        outdir,
        900,
        log_fn,
        cancel_flag,
        job_id,
    )

    live = _read_lines(httpx_file)
    # Strip any remaining ANSI codes from output lines
    _ansi = re.compile(r'\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])')
    live = [_ansi.sub('', l).strip() for l in live if l.strip()]
    if live:
        _write_lines(httpx_file, live)
    elif os.path.exists(resolved_file):
        # Fallback: if httpx produced no output (timeout/unreachable), use resolved hosts
        # as http:// entries so downstream steps still have something to work with
        resolved_hosts = _read_lines(resolved_file)
        fallback = [f"http://{h}" if not h.startswith("http") else h for h in resolved_hosts if h]
        if fallback:
            _write_lines(httpx_file, fallback)
            live = fallback
            log_fn(f"[http_probe] httpx produced no output; using {len(live)} resolved hosts as fallback", "WARNING")
    log_fn(f"[http_probe] httpx found {len(live)} live hosts", "INFO")
    return {"live_hosts": len(live)}


# ---------------------------------------------------------------------------
# Step: screenshot
# ---------------------------------------------------------------------------


async def run_screenshot(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    httpx_file = os.path.join(outdir, "httpx.txt")
    screenshots_dir = os.path.join(outdir, "screenshots")
    os.makedirs(screenshots_dir, exist_ok=True)

    if not os.path.exists(httpx_file) or not _read_lines(httpx_file):
        log_fn("[screenshot] No httpx.txt, skipping screenshots", "WARNING")
        return {"screenshots": 0}

    # Try gowitness first
    if _tool("gowitness"):
        rc, _, _ = await run_tool(
            [
                "gowitness",
                "file",
                "-f", httpx_file,
                "--screenshot-path", screenshots_dir,
                "--disable-db",
            ],
            outdir,
            900,
            log_fn,
            cancel_flag,
            job_id,
        )
    elif _tool("aquatone"):
        # aquatone reads from stdin
        hosts = _read_lines(httpx_file)
        try:
            proc = await asyncio.create_subprocess_exec(
                "aquatone",
                "-out", screenshots_dir,
                "-screenshot-timeout", "30000",
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=outdir,
            )
            input_data = "\n".join(hosts).encode()
            await asyncio.wait_for(proc.communicate(input=input_data), timeout=900)
        except asyncio.TimeoutError:
            log_fn("[screenshot] aquatone timed out", "WARNING")
        except Exception as exc:
            log_fn(f"[screenshot] aquatone error: {exc}", "WARNING")
    else:
        log_fn("[screenshot] Neither gowitness nor aquatone found, skipping", "WARNING")

    # Count screenshot files
    count = 0
    for fname in os.listdir(screenshots_dir):
        if fname.lower().endswith((".png", ".jpg", ".jpeg")):
            count += 1

    log_fn(f"[screenshot] Captured {count} screenshots", "INFO")
    return {"screenshots": count}


# ---------------------------------------------------------------------------
# Step: web_discovery
# ---------------------------------------------------------------------------


async def run_web_discovery(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    httpx_file = os.path.join(outdir, "httpx.txt")
    ffuf_dir = os.path.join(outdir, "ffuf")
    os.makedirs(ffuf_dir, exist_ok=True)

    live_hosts = _read_lines(httpx_file) if os.path.exists(httpx_file) else []
    # Extract just the URL (first field in httpx output)
    urls = []
    for line in live_hosts:
        url = line.split()[0] if line.split() else line
        if url.startswith("http"):
            urls.append(url)

    if not urls:
        log_fn("[web_discovery] No live hosts, skipping", "WARNING")
        return {"endpoints": 0}

    total_endpoints = 0
    wordlist = options.get("wordlist", "")

    tool_name = None
    if _tool("ffuf"):
        tool_name = "ffuf"
    elif _tool("feroxbuster"):
        tool_name = "feroxbuster"

    if not tool_name:
        log_fn("[web_discovery] Neither ffuf nor feroxbuster found, skipping", "WARNING")
        return {"endpoints": 0}

    for url in urls[:20]:  # Cap at 20 hosts
        if cancel_flag.get(job_id):
            break
        safe_name = re.sub(r"[^\w.-]", "_", url.replace("://", "_"))
        out_file = os.path.join(ffuf_dir, f"{safe_name}.json")

        if tool_name == "ffuf":
            cmd = [
                "ffuf",
                "-u", f"{url}/FUZZ",
                "-o", out_file,
                "-of", "json",
                "-mc", "200,201,204,301,302,307,401,403",
                "-t", "50",
                "-timeout", "10",
                "-recursion-depth", "1",
            ]
            if wordlist and os.path.exists(wordlist):
                cmd += ["-w", wordlist]
            else:
                # ffuf requires a wordlist; skip if none available
                log_fn(f"[web_discovery] No wordlist for ffuf, skipping {url}", "WARNING")
                continue
        else:
            cmd = [
                "feroxbuster",
                "-u", url,
                "-o", out_file,
                "--output-format", "json",
                "--silent",
                "--no-state",
            ]
            if wordlist and os.path.exists(wordlist):
                cmd += ["-w", wordlist]

        rc, stdout, _ = await run_tool(cmd, ffuf_dir, 300, log_fn, cancel_flag, job_id)

        # Count findings from JSON output
        if os.path.exists(out_file):
            try:
                import json
                with open(out_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    results = data.get("results", [])
                elif isinstance(data, list):
                    results = data
                else:
                    results = []
                total_endpoints += len(results)
            except Exception:
                pass

    log_fn(f"[web_discovery] Total endpoints discovered: {total_endpoints}", "INFO")
    return {"endpoints": total_endpoints}


# ---------------------------------------------------------------------------
# Step: vuln_scan_nuclei
# ---------------------------------------------------------------------------


async def run_vuln_nuclei(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    httpx_file = os.path.join(outdir, "httpx.txt")
    nuclei_file = os.path.join(outdir, "nuclei.txt")
    # Use JSONL export (one JSON object per line) — not -json-export which writes a JSON array
    nuclei_jsonl = os.path.join(outdir, "nuclei.jsonl")

    if not _tool("nuclei"):
        log_fn("[vuln_nuclei] nuclei not found, skipping", "WARNING")
        return {"critical": 0, "high": 0, "medium": 0, "low": 0}

    # Build target list: prefer httpx live hosts, fall back to direct target
    if os.path.exists(httpx_file) and _read_lines(httpx_file):
        # Extract only the URL part (first field) in case httpx output has extra fields
        raw_hosts = _read_lines(httpx_file)
        clean_hosts = []
        for line in raw_hosts:
            # Strip ANSI escape codes
            ansi_escape = re.compile(r'\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])')
            clean = ansi_escape.sub('', line).strip()
            url = clean.split()[0] if clean.split() else clean
            if url.startswith("http"):
                clean_hosts.append(url)
        if clean_hosts:
            # Write clean URL list for nuclei
            clean_hosts_file = os.path.join(outdir, "httpx_urls.txt")
            _write_lines(clean_hosts_file, clean_hosts)
            targets_flag = ["-l", clean_hosts_file]
        else:
            targets_flag = ["-u", f"https://{target}"]
    else:
        targets_flag = ["-u", f"https://{target}"]

    severity = options.get("nuclei_severity", "critical,high,medium")

    rc, stdout, _ = await run_tool(
        [
            "nuclei",
            *targets_flag,
            "-severity", severity,
            "-o", nuclei_file,
            "-jle", nuclei_jsonl,   # JSONL export: one JSON object per line
            "-silent",
            "-nc",                  # no color
            "-no-interactsh",
            "-timeout", "10",
            "-retries", "1",
            "-duc",                 # disable update check
        ],
        outdir,
        1800,
        log_fn,
        cancel_flag,
        job_id,
    )

    counts: dict[str, int] = {"critical": 0, "high": 0, "medium": 0, "low": 0, "info": 0}
    import json as _json

    # Parse JSONL output (one JSON object per line)
    if os.path.exists(nuclei_jsonl):
        try:
            with open(nuclei_jsonl, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        entry = _json.loads(line)
                        sev = entry.get("info", {}).get("severity", "info").lower()
                        if sev in counts:
                            counts[sev] += 1
                    except Exception:
                        pass
        except Exception as exc:
            log_fn(f"[vuln_nuclei] Failed to parse nuclei.jsonl: {exc}", "WARNING")

    # Also keep a backward-compat JSON file (array format for report endpoint)
    if counts and any(counts.values()):
        try:
            findings_list = []
            if os.path.exists(nuclei_jsonl):
                with open(nuclei_jsonl, "r", encoding="utf-8") as f:
                    for line in f:
                        try:
                            findings_list.append(_json.loads(line.strip()))
                        except Exception:
                            pass
            nuclei_json = os.path.join(outdir, "nuclei.json")
            with open(nuclei_json, "w", encoding="utf-8") as f:
                for entry in findings_list:
                    f.write(_json.dumps(entry) + "\n")
        except Exception:
            pass

    # Fallback: parse text output if JSONL empty
    if not any(counts.values()) and os.path.exists(nuclei_file):
        for line in _read_lines(nuclei_file):
            m = re.search(r"\[(critical|high|medium|low|info)\]", line, re.I)
            if m:
                sev = m.group(1).lower()
                if sev in counts:
                    counts[sev] += 1

    log_fn(
        f"[vuln_nuclei] Findings - critical:{counts['critical']} high:{counts['high']} "
        f"medium:{counts['medium']} low:{counts['low']}",
        "INFO",
    )
    return counts


# ---------------------------------------------------------------------------
# Step: vuln_scan_nikto
# ---------------------------------------------------------------------------


async def run_vuln_nikto(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    httpx_file = os.path.join(outdir, "httpx.txt")
    nikto_dir = os.path.join(outdir, "nikto")
    os.makedirs(nikto_dir, exist_ok=True)

    if not _tool("nikto"):
        log_fn("[vuln_nikto] nikto not found, skipping", "WARNING")
        return {"nikto_findings": 0}

    live_hosts = _read_lines(httpx_file) if os.path.exists(httpx_file) else [f"https://{target}"]
    urls = []
    for line in live_hosts:
        url = line.split()[0] if line.split() else line
        if url.startswith("http"):
            urls.append(url)

    total_findings = 0

    for url in urls[:10]:  # cap at 10
        if cancel_flag.get(job_id):
            break
        safe_name = re.sub(r"[^\w.-]", "_", url.replace("://", "_"))
        out_file = os.path.join(nikto_dir, f"{safe_name}.txt")

        rc, stdout, _ = await run_tool(
            ["nikto", "-h", url, "-o", out_file, "-Format", "txt", "-nointeractive"],
            nikto_dir,
            600,
            log_fn,
            cancel_flag,
            job_id,
        )

        if os.path.exists(out_file):
            findings = [l for l in _read_lines(out_file) if l.startswith("+ ")]
            total_findings += len(findings)
            log_fn(f"[vuln_nikto] {url}: {len(findings)} findings", "INFO")

    log_fn(f"[vuln_nikto] Total nikto findings: {total_findings}", "INFO")
    return {"nikto_findings": total_findings}


# ---------------------------------------------------------------------------
# Step: port_scan_nmap
# ---------------------------------------------------------------------------


async def run_nmap(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    if not _tool("nmap"):
        log_fn("[nmap] nmap not found, skipping", "WARNING")
        return {"nmap_hosts": 0, "nmap_open_ports": 0}

    # Scan the base domain + any discovered subdomains (cap at 20)
    subs_file = os.path.join(outdir, "subdomains.txt")
    targets: list[str] = [target]
    if os.path.exists(subs_file):
        extra = _read_lines(subs_file)[:19]
        targets.extend(extra)

    nmap_dir = os.path.join(outdir, "nmap")
    os.makedirs(nmap_dir, exist_ok=True)

    out_xml = os.path.join(nmap_dir, "scan.xml")

    # Build nmap command from allowlisted flags — never pass user-supplied strings directly
    _NMAP_ALLOWED_FLAGS = {"-sV", "-T1", "-T2", "-T3", "-T4", "--open", "-Pn", "-n"}
    _NMAP_ALLOWED_PREFIXES = ("-p",)

    default_ports = "80,443,8080,8443,22,21,25,3306,5432,6379,27017,9200,9300"
    port_spec = options.get("nmap_ports", default_ports)
    # Validate port spec: only digits and commas
    if not re.match(r"^[\d,\-]+$", str(port_spec)):
        port_spec = default_ports

    # On Windows or without root, -sS (SYN scan) requires privileges; use -sT (TCP connect)
    import sys as _sys
    if _sys.platform == "win32" or os.geteuid() != 0 if hasattr(os, 'geteuid') else True:
        scan_type = "-sT"
    else:
        scan_type = "-sV"

    cmd = ["nmap", scan_type, "-T4", "--open", "-Pn", "-p", port_spec, "-oX", out_xml] + targets[:20]

    rc, stdout, stderr = await run_tool(cmd, nmap_dir, 600, log_fn, cancel_flag, job_id)

    open_ports = 0
    hosts_up = 0

    if os.path.exists(out_xml):
        # Parse XML to extract port count
        try:
            import xml.etree.ElementTree as ET
            tree = ET.parse(out_xml)
            root = tree.getroot()
            for host in root.findall("host"):
                state = host.find("status")
                if state is not None and state.get("state") == "up":
                    hosts_up += 1
                ports_el = host.find("ports")
                if ports_el is not None:
                    for port in ports_el.findall("port"):
                        st = port.find("state")
                        if st is not None and st.get("state") == "open":
                            open_ports += 1
        except Exception as exc:
            log_fn(f"[nmap] Failed to parse XML: {exc}", "WARNING")

    log_fn(f"[nmap] Hosts up: {hosts_up} | Open ports: {open_ports}", "INFO")
    return {"nmap_hosts": hosts_up, "nmap_open_ports": open_ports}


# ---------------------------------------------------------------------------
# Step: subdomain_takeover
# ---------------------------------------------------------------------------

# CNAME fingerprints → service name (known takeover-vulnerable services)
_TAKEOVER_FINGERPRINTS: dict[str, str] = {
    "amazonaws.com": "AWS S3",
    "s3.amazonaws.com": "AWS S3",
    "elasticbeanstalk.com": "AWS Elastic Beanstalk",
    "cloudfront.net": "AWS CloudFront",
    "github.io": "GitHub Pages",
    "github.com": "GitHub Pages",
    "herokussl.com": "Heroku",
    "herokudns.com": "Heroku",
    "herokuapp.com": "Heroku",
    "azurewebsites.net": "Azure Web App",
    "cloudapp.azure.com": "Azure Cloud",
    "trafficmanager.net": "Azure Traffic Manager",
    "zendesk.com": "Zendesk",
    "wpengine.com": "WP Engine",
    "ghost.io": "Ghost",
    "tumblr.com": "Tumblr",
    "fastly.net": "Fastly",
    "pantheonsite.io": "Pantheon",
    "myshopify.com": "Shopify",
    "bitbucket.io": "Bitbucket",
    "netlify.app": "Netlify",
    "netlify.com": "Netlify",
    "surge.sh": "Surge",
    "readme.io": "ReadMe",
    "uservoice.com": "UserVoice",
    "statuspage.io": "Statuspage",
    "webflow.io": "Webflow",
    "cargo.site": "Cargo",
    "launchrock.com": "Launchrock",
    "feedpress.me": "Feedpress",
}


async def run_subdomain_takeover(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    subs_file = os.path.join(outdir, "subdomains.txt")
    if not os.path.exists(subs_file):
        log_fn("[takeover] No subdomains.txt, skipping", "WARNING")
        return {"takeover_candidates": 0}

    subs = _read_lines(subs_file)
    if not subs:
        return {"takeover_candidates": 0}

    candidates: list[dict] = []
    dig_available = bool(_tool("dig"))

    async def _resolve_cname(subdomain: str) -> str:
        """Return CNAME target for subdomain, empty string if NXDOMAIN or error."""
        if dig_available:
            try:
                proc = await asyncio.create_subprocess_exec(
                    "dig", "+short", "CNAME", subdomain,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL,
                )
                out, _ = await asyncio.wait_for(proc.communicate(), timeout=10)
                return out.decode("utf-8", errors="replace").strip().rstrip(".")
            except Exception:
                return ""
        # Fallback: Python socket getfqdn (less reliable for CNAME)
        try:
            import socket
            fqdn = await asyncio.get_event_loop().run_in_executor(None, socket.getfqdn, subdomain)
            return fqdn if fqdn != subdomain else ""
        except Exception:
            return ""

    async def _check_nxdomain(subdomain: str) -> bool:
        """Return True if subdomain resolves to NXDOMAIN (dangling DNS)."""
        if dig_available:
            try:
                proc = await asyncio.create_subprocess_exec(
                    "dig", "+short", subdomain,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL,
                )
                out, _ = await asyncio.wait_for(proc.communicate(), timeout=10)
                return not out.decode("utf-8", errors="replace").strip()
            except Exception:
                return False
        return False

    log_fn(f"[takeover] Checking {len(subs)} subdomains for takeover candidates...", "INFO")

    # Process in chunks to avoid hammering DNS
    chunk_size = 10
    for i in range(0, min(len(subs), 200), chunk_size):
        if cancel_flag.get(job_id):
            break
        chunk = subs[i:i + chunk_size]
        tasks = [_resolve_cname(s) for s in chunk]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        for sub, cname in zip(chunk, results):
            if isinstance(cname, Exception) or not cname:
                continue
            cname_lower = cname.lower()
            for fingerprint, service in _TAKEOVER_FINGERPRINTS.items():
                if fingerprint in cname_lower:
                    # Check if the target actually resolves (NXDOMAIN = takeover possible)
                    nxdomain = await _check_nxdomain(sub)
                    candidates.append({
                        "subdomain": sub,
                        "cname": cname,
                        "service": service,
                        "nxdomain": nxdomain,
                        "risk": "high" if nxdomain else "medium",
                    })
                    log_fn(
                        f"[takeover] {'⚠️ NXDOMAIN' if nxdomain else 'CNAME'} candidate: "
                        f"{sub} → {cname} ({service})",
                        "WARNING" if nxdomain else "INFO",
                    )
                    break

    # Save results
    out_file = os.path.join(outdir, "takeover_candidates.json")
    try:
        with open(out_file, "w", encoding="utf-8") as f:
            import json as _json
            _json.dump(candidates, f, indent=2)
    except Exception as exc:
        log_fn(f"[takeover] Failed to write results: {exc}", "WARNING")

    high_risk = sum(1 for c in candidates if c["risk"] == "high")
    log_fn(
        f"[takeover] Done. Candidates: {len(candidates)} "
        f"(high risk / NXDOMAIN: {high_risk})",
        "INFO",
    )
    return {"takeover_candidates": len(candidates), "takeover_high_risk": high_risk}


# ---------------------------------------------------------------------------
# Step: js_secret_finder
# ---------------------------------------------------------------------------

# Regex patterns keyed by secret type
_JS_SECRET_PATTERNS: list[tuple[str, str]] = [
    ("AWS Access Key",       r"AKIA[0-9A-Z]{16}"),
    ("AWS Secret Key",       r"(?i)aws.{0,20}secret.{0,5}['\"]([A-Za-z0-9/+=]{40})['\"]"),
    ("Google API Key",       r"AIza[0-9A-Za-z\-_]{35}"),
    ("GitHub Token",         r"gh[pousr]_[A-Za-z0-9_]{36,255}"),
    ("Slack Token",          r"xox[baprs]-[A-Za-z0-9\-]{10,}"),
    ("Stripe Secret Key",    r"sk_live_[0-9a-zA-Z]{24,}"),
    ("Stripe Publishable",   r"pk_live_[0-9a-zA-Z]{24,}"),
    ("Twilio Auth Token",    r"(?i)twilio.{0,20}['\"]([a-f0-9]{32})['\"]"),
    ("SendGrid Key",         r"SG\.[a-zA-Z0-9_\-]{22}\.[a-zA-Z0-9_\-]{43}"),
    ("JWT Token",            r"eyJ[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+"),
    ("Private Key",          r"-----BEGIN (?:RSA |EC |DSA )?PRIVATE KEY-----"),
    ("Bearer Token",         r"(?i)['\"]?Authorization['\"]?\s*[:=]\s*['\"]?Bearer\s+([A-Za-z0-9\-._~+/]+=*)"),
    ("Basic Auth Creds",     r"(?i)['\"]?Authorization['\"]?\s*[:=]\s*['\"]?Basic\s+([A-Za-z0-9+/]+=*)"),
    ("Password in JS",       r"(?i)['\"]?password['\"]?\s*[:=]\s*['\"]([^'\"]{8,})['\"]"),
    ("API Key Generic",      r"(?i)['\"]?api[_\-]?key['\"]?\s*[:=]\s*['\"]([A-Za-z0-9_\-]{16,})['\"]"),
    ("Secret Generic",       r"(?i)['\"]?secret['\"]?\s*[:=]\s*['\"]([A-Za-z0-9_\-]{16,})['\"]"),
    ("Internal URL",         r"https?://(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)[^\s'\"]*"),
    ("S3 Bucket",            r"s3[./](?:[a-z0-9\-]{3,63}\.)?amazonaws\.com/[a-z0-9\-]{3,63}"),
]

_FALSE_POSITIVE_VALUES = {
    "password", "changeme", "your_password", "enter_password", "secret",
    "your_secret", "api_key", "your_api_key", "xxxxxxxxxxxxxxxx",
    "placeholder", "example", "test", "demo", "dummy",
}

import re as _re


def _scan_js_content(url: str, content: str) -> list[dict]:
    """Scan JS content for secrets using regex patterns."""
    findings: list[dict] = []
    seen: set[str] = set()

    for secret_type, pattern in _JS_SECRET_PATTERNS:
        try:
            matches = _re.findall(pattern, content)
        except Exception:
            continue
        for match in matches:
            val = match if isinstance(match, str) else match[0] if match else ""
            val = val.strip()
            if len(val) < 6:
                continue
            if val.lower() in _FALSE_POSITIVE_VALUES:
                continue
            key = f"{secret_type}:{val[:40]}"
            if key in seen:
                continue
            seen.add(key)
            findings.append({
                "url": url,
                "type": secret_type,
                "value": val[:200],
                "severity": "high" if any(k in secret_type for k in ("Private Key", "AWS Secret", "Bearer", "GitHub")) else "medium",
            })
    return findings


async def run_js_secret_finder(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    """Fetch JS files from discovered live hosts and scan for secrets/tokens."""
    import aiohttp as _aiohttp

    httpx_file = os.path.join(outdir, "httpx.txt")
    if not os.path.exists(httpx_file):
        log_fn("[js_secrets] No httpx.txt, skipping", "WARNING")
        return {"js_secrets": 0}

    live_urls = _read_lines(httpx_file)
    if not live_urls:
        return {"js_secrets": 0}

    all_findings: list[dict] = []
    js_urls_checked = 0

    connector = _aiohttp.TCPConnector(ssl=False, limit=10)
    timeout = _aiohttp.ClientTimeout(total=15, connect=5)
    headers = {"User-Agent": "Mozilla/5.0 (compatible; PentestArsenal/3.0)"}

    async with _aiohttp.ClientSession(connector=connector, timeout=timeout, headers=headers) as session:
        for base_url in live_urls[:30]:  # cap at 30 hosts
            if cancel_flag.get(job_id):
                break
            base_url = base_url.strip()
            if not base_url.startswith("http"):
                continue

            # Fetch the HTML to find <script src> links
            try:
                async with session.get(base_url, allow_redirects=True) as resp:
                    if resp.status >= 400:
                        continue
                    html = await resp.text(errors="replace")
            except Exception as exc:
                log_fn(f"[js_secrets] {base_url}: {exc}", "DEBUG")
                continue

            # Extract JS file URLs
            script_srcs = _re.findall(r'<script[^>]+src=["\']([^"\']+\.js[^"\']*)["\']', html, _re.IGNORECASE)
            js_urls: list[str] = []
            for src in script_srcs[:20]:  # cap per page
                if src.startswith("http"):
                    js_urls.append(src)
                elif src.startswith("//"):
                    js_urls.append("https:" + src)
                elif src.startswith("/"):
                    from urllib.parse import urlparse
                    parsed = urlparse(base_url)
                    js_urls.append(f"{parsed.scheme}://{parsed.netloc}{src}")
                else:
                    js_urls.append(base_url.rstrip("/") + "/" + src.lstrip("/"))

            for js_url in js_urls:
                if cancel_flag.get(job_id):
                    break
                try:
                    async with session.get(js_url, allow_redirects=True) as resp:
                        if resp.status >= 400:
                            continue
                        content = await resp.text(errors="replace")
                    js_urls_checked += 1
                    findings = _scan_js_content(js_url, content)
                    if findings:
                        log_fn(f"[js_secrets] Found {len(findings)} secrets in {js_url}", "WARNING")
                    all_findings.extend(findings)
                except Exception:
                    continue

    # Save results
    out_file = os.path.join(outdir, "js_secrets.json")
    try:
        import json as _json
        with open(out_file, "w", encoding="utf-8") as f:
            _json.dump(all_findings, f, indent=2)
    except Exception as exc:
        log_fn(f"[js_secrets] Failed to write results: {exc}", "WARNING")

    log_fn(f"[js_secrets] Done. JS files checked: {js_urls_checked}, secrets found: {len(all_findings)}", "INFO")
    return {"js_secrets": len(all_findings), "js_files_checked": js_urls_checked}


# ---------------------------------------------------------------------------
# Step: cloud_asset_discovery
# ---------------------------------------------------------------------------

# CNAME/hostname patterns that indicate cloud provider ownership
_CLOUD_PATTERNS: list[tuple[str, str, str]] = [
    # (provider, service, regex_pattern)
    ("AWS", "S3 Bucket",            r"[a-z0-9\-]+\.s3(?:[-\.][\w\-]+)?\.amazonaws\.com"),
    ("AWS", "CloudFront",           r"[a-z0-9\-]+\.cloudfront\.net"),
    ("AWS", "Elastic Beanstalk",    r"[a-z0-9\-]+\.elasticbeanstalk\.com"),
    ("AWS", "Lambda URL",           r"[a-z0-9\-]+\.lambda-url\.[a-z0-9\-]+\.on\.aws"),
    ("AWS", "API Gateway",          r"[a-z0-9\-]+\.execute-api\.[a-z0-9\-]+\.amazonaws\.com"),
    ("AWS", "Amplify",              r"[a-z0-9\-]+\.amplifyapp\.com"),
    ("AWS", "AppRunner",            r"[a-z0-9\-]+\.awsapprunner\.com"),
    ("Azure", "Web App",            r"[a-z0-9\-]+\.azurewebsites\.net"),
    ("Azure", "Blob Storage",       r"[a-z0-9\-]+\.blob\.core\.windows\.net"),
    ("Azure", "CDN",                r"[a-z0-9\-]+\.azureedge\.net"),
    ("Azure", "Static Web App",     r"[a-z0-9\-]+\.azurestaticapps\.net"),
    ("Azure", "Container Instances",r"[a-z0-9\-]+\.azurecontainer\.io"),
    ("Azure", "Traffic Manager",    r"[a-z0-9\-]+\.trafficmanager\.net"),
    ("GCP", "Cloud Storage",        r"storage\.googleapis\.com/[a-z0-9\-_]+"),
    ("GCP", "Cloud Run",            r"[a-z0-9\-]+\.run\.app"),
    ("GCP", "App Engine",           r"[a-z0-9\-]+\.appspot\.com"),
    ("GCP", "Firebase",             r"[a-z0-9\-]+\.firebaseapp\.com"),
    ("GCP", "Firebase Hosting",     r"[a-z0-9\-]+\.web\.app"),
    ("Cloudflare", "Workers",       r"[a-z0-9\-]+\.workers\.dev"),
    ("Cloudflare", "Pages",         r"[a-z0-9\-]+\.pages\.dev"),
    ("Netlify", "Hosting",          r"[a-z0-9\-]+\.netlify\.app"),
    ("Vercel", "Hosting",           r"[a-z0-9\-]+\.vercel\.app"),
    ("Heroku", "Dyno",              r"[a-z0-9\-]+\.herokuapp\.com"),
    ("DigitalOcean", "App Platform",r"[a-z0-9\-]+\.ondigitalocean\.app"),
    ("Render", "Service",           r"[a-z0-9\-]+\.onrender\.com"),
    ("Railway", "Service",          r"[a-z0-9\-]+\.railway\.app"),
    ("Fly.io", "Service",           r"[a-z0-9\-]+\.fly\.dev"),
]

_CLOUD_PATTERNS_COMPILED = [(p, s, _re.compile(r, _re.IGNORECASE)) for p, s, r in _CLOUD_PATTERNS]


async def run_cloud_asset_discovery(
    target: str,
    outdir: str,
    options: dict,
    log_fn: Callable,
    cancel_flag: dict,
    job_id: str,
) -> dict:
    """
    Scan discovered subdomains and CNAME records for cloud provider fingerprints.
    No external API keys required — works offline against DNS data from previous steps.
    """
    subs_file = os.path.join(outdir, "subdomains.txt")
    resolved_file = os.path.join(outdir, "resolved.txt")

    # Collect all hostnames to inspect
    all_hosts: list[str] = [target]
    if os.path.exists(subs_file):
        all_hosts.extend(_read_lines(subs_file))
    if os.path.exists(resolved_file):
        # resolved.txt has "hostname [IP]" format — extract the hostname part
        for line in _read_lines(resolved_file):
            h = line.split()[0]
            if h and h not in all_hosts:
                all_hosts.append(h)

    all_hosts = list(dict.fromkeys(all_hosts))  # deduplicate, preserve order
    log_fn(f"[cloud_discovery] Scanning {len(all_hosts)} hostnames for cloud assets...", "INFO")

    assets: list[dict] = []
    seen_keys: set[str] = set()

    def _match_hostname(hostname: str) -> list[dict]:
        found = []
        for provider, service, pattern in _CLOUD_PATTERNS_COMPILED:
            if pattern.search(hostname):
                key = f"{provider}:{service}:{hostname}"
                if key not in seen_keys:
                    seen_keys.add(key)
                    found.append({
                        "hostname": hostname,
                        "provider": provider,
                        "service": service,
                    })
        return found

    for host in all_hosts:
        if cancel_flag.get(job_id):
            break
        matches = _match_hostname(host)
        assets.extend(matches)

    # Also resolve CNAMEs for subdomains and check those
    dig_available = bool(_tool("dig"))
    if dig_available:
        async def _get_cname(h: str) -> str:
            try:
                proc = await asyncio.create_subprocess_exec(
                    "dig", "+short", "CNAME", h,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL,
                )
                out, _ = await asyncio.wait_for(proc.communicate(), timeout=8)
                return out.decode("utf-8", errors="replace").strip().rstrip(".")
            except Exception:
                return ""

        # Check CNAMEs in chunks
        chunk_size = 15
        cname_hosts = all_hosts[:100]  # cap to avoid too many DNS lookups
        for i in range(0, len(cname_hosts), chunk_size):
            if cancel_flag.get(job_id):
                break
            chunk = cname_hosts[i:i + chunk_size]
            cnames = await asyncio.gather(*[_get_cname(h) for h in chunk], return_exceptions=True)
            for host, cname in zip(chunk, cnames):
                if isinstance(cname, Exception) or not cname:
                    continue
                matches = _match_hostname(cname)
                for m in matches:
                    m["via_cname"] = True
                    m["source_host"] = host
                assets.extend(matches)

    # Deduplicate final list
    final_assets: list[dict] = []
    final_seen: set[str] = set()
    for a in assets:
        key = f"{a['provider']}:{a['service']}:{a['hostname']}"
        if key not in final_seen:
            final_seen.add(key)
            final_assets.append(a)

    # Group by provider for summary
    by_provider: dict[str, int] = {}
    for a in final_assets:
        by_provider[a["provider"]] = by_provider.get(a["provider"], 0) + 1

    summary = ", ".join(f"{p}:{n}" for p, n in sorted(by_provider.items()))
    log_fn(f"[cloud_discovery] Found {len(final_assets)} cloud assets. {summary}", "INFO")

    # Save results
    out_file = os.path.join(outdir, "cloud_assets.json")
    try:
        import json as _json
        with open(out_file, "w", encoding="utf-8") as f:
            _json.dump(final_assets, f, indent=2)
    except Exception as exc:
        log_fn(f"[cloud_discovery] Failed to write results: {exc}", "WARNING")

    return {"cloud_assets": len(final_assets), "cloud_providers": by_provider}


# ---------------------------------------------------------------------------
# Main pipeline runner
# ---------------------------------------------------------------------------

STEP_FUNCTIONS = {
    "subdomain_enum": run_subdomain_enum,
    "dns_probe": run_dns_probe,
    "http_probe": run_http_probe,
    "screenshot": run_screenshot,
    "web_discovery": run_web_discovery,
    "port_scan_nmap": run_nmap,
    "subdomain_takeover": run_subdomain_takeover,
    "js_secret_finder": run_js_secret_finder,
    "cloud_asset_discovery": run_cloud_asset_discovery,
    "vuln_scan_nuclei": run_vuln_nuclei,
    "vuln_scan_nikto": run_vuln_nikto,
}


async def run_pipeline(
    job: Any,
    pause_event: asyncio.Event,
    cancel_flag: dict,
    broadcast_fn: Callable,
) -> None:
    """
    Execute the recon pipeline for a job.
    Respects pause_event and cancel_flag throughout.
    """
    from config import settings

    target = job.target
    # Use absolute path so file args to subprocesses are unambiguous regardless of cwd
    outdir = os.path.abspath(os.path.join(settings.DATA_DIR, target))
    os.makedirs(outdir, exist_ok=True)

    requested_steps: list[str] = job.config.get("steps", PIPELINE_STEPS)
    options: dict = job.config.get("options", {})

    # Filter to valid steps in canonical order
    steps_to_run = [s for s in PIPELINE_STEPS if s in requested_steps]

    # Pre-calculate cumulative progress weights
    total_weight = sum(STEP_WEIGHTS.get(s, 10) for s in steps_to_run)
    if total_weight == 0:
        total_weight = 1

    completed_weight = 0

    def job_log(message: str, level: str = "INFO") -> None:
        entry = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": level,
            "message": message,
        }
        job.logs.append(entry)
        # Keep last 500 log entries in memory
        if len(job.logs) > 500:
            job.logs = job.logs[-500:]
        log_level = getattr(logging, level.upper(), logging.INFO)
        logger.log(log_level, "[job:%s] %s", job.id, message)

    job_log(f"Pipeline started for target: {target}", "INFO")

    for step_name in steps_to_run:
        # Check cancel
        if cancel_flag.get(job.id):
            job_log(f"Pipeline cancelled before step: {step_name}", "INFO")
            job.status = "cancelled"
            await broadcast_fn({"type": "job_update", "job": _job_dict(job)})
            try:
                from notifications import notify_pipeline_complete
                await notify_pipeline_complete(target=target, job_id=job.id, status="cancelled", results=job.results)
            except Exception:
                pass
            return

        # Check/wait for pause
        if not pause_event.is_set():
            job_log(f"Pipeline paused before step: {step_name}", "INFO")
            job.status = "paused"
            await broadcast_fn({"type": "job_update", "job": _job_dict(job)})
            await pause_event.wait()
            if cancel_flag.get(job.id):
                job.status = "cancelled"
                await broadcast_fn({"type": "job_update", "job": _job_dict(job)})
                return
            job.status = "running"

        # Update progress
        step_weight = STEP_WEIGHTS.get(step_name, 10)
        step_progress_start = int(completed_weight / total_weight * 100)
        job.progress = step_progress_start
        job.current_step = step_name
        await broadcast_fn({"type": "job_update", "job": _job_dict(job)})

        job_log(f"Starting step: {step_name}", "INFO")

        step_fn = STEP_FUNCTIONS.get(step_name)
        if step_fn is None:
            job_log(f"Unknown step: {step_name}, skipping", "WARNING")
            completed_weight += step_weight
            continue

        try:
            result = await step_fn(
                target=target,
                outdir=outdir,
                options=options,
                log_fn=job_log,
                cancel_flag=cancel_flag,
                job_id=job.id,
            )
            job.results.update(result)
            job_log(f"Step {step_name} completed: {result}", "INFO")
        except Exception as exc:
            job_log(f"Step {step_name} failed: {exc}", "ERROR")
            logger.exception("Step %s failed for job %s", step_name, job.id)
            # Continue with next step rather than aborting the whole pipeline

        completed_weight += step_weight
        job.progress = min(int(completed_weight / total_weight * 100), 99)
        await broadcast_fn({"type": "job_update", "job": _job_dict(job)})

    job_log("Pipeline completed", "INFO")
    job.progress = 100
    job.current_step = "done"

    # Save recon snapshot for historical diff
    try:
        import json as _json
        snapshot_path = os.path.join(outdir, "snapshot.json")
        prev_path = os.path.join(outdir, "snapshot_prev.json")

        # Rotate: current → prev
        if os.path.exists(snapshot_path):
            import shutil as _shutil
            _shutil.copy2(snapshot_path, prev_path)

        # Build snapshot from scan artefacts
        subs = _read_lines(os.path.join(outdir, "subdomains.txt"))
        hosts = _read_lines(os.path.join(outdir, "httpx.txt"))

        nuclei_findings: list[dict] = []
        nuclei_json_path = os.path.join(outdir, "nuclei.json")
        if os.path.exists(nuclei_json_path):
            with open(nuclei_json_path, "r", encoding="utf-8") as _f:
                for _line in _f:
                    _line = _line.strip()
                    if not _line:
                        continue
                    try:
                        _entry = _json.loads(_line)
                        nuclei_findings.append({
                            "template": _entry.get("template-id", ""),
                            "name": _entry.get("info", {}).get("name", ""),
                            "severity": _entry.get("info", {}).get("severity", "info").lower(),
                            "host": _entry.get("host", ""),
                        })
                    except Exception:
                        pass

        snapshot = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "job_id": job.id,
            "subdomains": subs,
            "hosts": hosts,
            "nuclei": nuclei_findings,
        }
        with open(snapshot_path, "w", encoding="utf-8") as _f:
            _json.dump(snapshot, _f, indent=2)
        job_log(f"Snapshot saved ({len(subs)} subs, {len(hosts)} hosts, {len(nuclei_findings)} vulns)", "INFO")
    except Exception as exc:
        logger.warning("Failed to save recon snapshot: %s", exc)

    try:
        from notifications import notify_pipeline_complete
        await notify_pipeline_complete(
            target=target,
            job_id=job.id,
            status="completed",
            results=job.results,
        )
    except Exception as exc:
        logger.warning("Notification error: %s", exc)


def _job_dict(job: Any) -> dict:
    from dataclasses import asdict
    try:
        return asdict(job)
    except Exception:
        return {}
