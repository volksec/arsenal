"""
PentestArsenal Backend - Main FastAPI application.
Exposes REST API + WebSocket for the React SPA.
"""
from __future__ import annotations

import asyncio
import json
import logging
import logging.handlers
import os
import re
import uuid
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import aiofiles
import aiohttp
from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    File,
    HTTPException,
    Query,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from auth import (
    UserInDB,
    auth_router,
    ensure_default_admin,
    get_current_user,
    get_current_user_flexible,
    require_admin,
    require_pentester,
    users_router,
)
from cleanup import cleanup_manager
from config import settings
from jobs import Job, broadcast_job_update, job_manager, job_to_dict, set_broadcast_fn
from monitor import monitor_manager
from system_monitor import get_stats
from ai_assistant import ai_router
from bug_programs import programs_router
from sysreptor import sysreptor_router
from integrations import integrations_router
from notifications import notifications_router
from nuclei_templates import templates_router
from docx_export import docx_router
from ssl_analyzer import ssl_router
from asn_lookup import asn_router
from audit_log import audit_router, log_action
from ocr_service import ocr_router
from pdf_export import pdf_router
from persona import SUPPORTED_COUNTRIES, generate_personas
from tools_check import check_tools, try_install

# ---------------------------------------------------------------------------
# Logging setup: in-memory ring buffer for /api/logs endpoint
# ---------------------------------------------------------------------------

LOG_BUFFER_SIZE = 1000
_log_buffer: deque = deque(maxlen=LOG_BUFFER_SIZE)


class _BufferHandler(logging.Handler):
    """Custom handler that appends log records to in-memory deque."""

    def emit(self, record: logging.LogRecord) -> None:
        try:
            entry = {
                "ts": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(),
                "level": record.levelname,
                "source": record.name,
                "message": self.format(record),
            }
            _log_buffer.append(entry)
        except Exception:
            pass


def _setup_logging() -> None:
    fmt = logging.Formatter("%(asctime)s %(levelname)-8s %(name)s: %(message)s")
    root = logging.getLogger()
    root.setLevel(logging.INFO)

    # Console handler
    ch = logging.StreamHandler()
    ch.setFormatter(fmt)
    root.addHandler(ch)

    # In-memory buffer handler
    bh = _BufferHandler()
    bh.setFormatter(fmt)
    root.addHandler(bh)


_setup_logging()
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

app = FastAPI(
    title="PentestArsenal Backend",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

# ---------------------------------------------------------------------------
# WebSocket manager
# ---------------------------------------------------------------------------


class WSManager:
    def __init__(self) -> None:
        self.connections: list[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.connections.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        try:
            self.connections.remove(ws)
        except ValueError:
            pass

    async def broadcast(self, msg: dict) -> None:
        dead: list[WebSocket] = []
        for ws in list(self.connections):
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


ws_manager = WSManager()


# Wire up the job broadcast function to use our ws_manager
async def _ws_broadcast(msg: dict) -> None:
    await ws_manager.broadcast(msg)


set_broadcast_fn(_ws_broadcast)

# ---------------------------------------------------------------------------
# Startup / shutdown
# ---------------------------------------------------------------------------


@app.on_event("startup")
async def on_startup() -> None:
    logger.info("Starting PentestArsenal Backend...")

    # Ensure data directory exists
    os.makedirs(settings.DATA_DIR, exist_ok=True)

    # Create default admin user if needed
    ensure_default_admin()

    # Start job manager workers
    await job_manager.start()

    # Start cleanup scheduler
    cleanup_manager.start()

    # Start monitor manager
    await monitor_manager.start()

    # Initial tools check
    tools = check_tools()
    available = sum(1 for t in tools.values() if t["available"])
    logger.info("Tools check: %d/%d available", available, len(tools))

    logger.info(
        "Backend ready on %s:%d (HTTPS=%s)",
        settings.HOST, settings.PORT, settings.HTTPS,
    )


@app.on_event("shutdown")
async def on_shutdown() -> None:
    cleanup_manager.stop()
    await monitor_manager.stop()
    logger.info("Backend shutdown complete")


# ---------------------------------------------------------------------------
# Register routers
# ---------------------------------------------------------------------------

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(audit_router)

# ---------------------------------------------------------------------------
# /api/jobs
# ---------------------------------------------------------------------------

jobs_router = APIRouter(prefix="/api/jobs", tags=["jobs"])


class CreateJobRequest(BaseModel):
    target: str
    steps: list[str] = [
        "subdomain_enum",
        "dns_probe",
        "http_probe",
        "screenshot",
        "web_discovery",
        "vuln_scan_nuclei",
        "vuln_scan_nikto",
    ]
    options: dict = {}


@jobs_router.get("/")
async def list_jobs(_: UserInDB = Depends(get_current_user)) -> list[dict]:
    return [job_to_dict(j) for j in job_manager.list_jobs()]


@jobs_router.get("/completed")
async def list_completed_jobs(_: UserInDB = Depends(get_current_user)) -> list[dict]:
    return job_manager.list_completed()


@jobs_router.post("/", status_code=201)
async def create_job(
    req: CreateJobRequest,
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    target = req.target.strip()
    if not target:
        raise HTTPException(status_code=400, detail="Target cannot be empty")
    # Whitelist: only valid domain/IP chars — prevents path traversal and shell injection
    if not re.match(r"^[a-zA-Z0-9.\-]{1,253}$", target):
        raise HTTPException(status_code=400, detail="Invalid target: only alphanumeric, dots and hyphens allowed")

    job = Job(
        id=f"job_{uuid.uuid4().hex[:8]}",
        target=target,
        status="queued",
        created_at=datetime.now(timezone.utc).isoformat(),
        config={"steps": req.steps, "options": req.options},
        created_by=current_user.username,
    )
    await job_manager.submit(job)
    log_action("job.create", current_user.username, target=target, details={"job_id": job.id, "steps": req.steps})
    return job_to_dict(job)


@jobs_router.get("/{job_id}")
async def get_job(
    job_id: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    job = job_manager.get_job(job_id)
    if job is None:
        # Check completed jobs
        completed = job_manager.list_completed()
        for j in completed:
            if j.get("id") == job_id:
                return j
        raise HTTPException(status_code=404, detail="Job not found")
    return job_to_dict(job)


@jobs_router.post("/{job_id}/pause")
async def pause_job(
    job_id: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    try:
        await job_manager.pause(job_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not found")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    job = job_manager.get_job(job_id)
    return job_to_dict(job) if job else {"status": "paused"}


@jobs_router.post("/{job_id}/resume")
async def resume_job(
    job_id: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    try:
        await job_manager.resume(job_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not found")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    job = job_manager.get_job(job_id)
    return job_to_dict(job) if job else {"status": "running"}


class DeleteCompletedRequest(BaseModel):
    job_ids: list[str] = []  # empty list = delete all


@jobs_router.delete("/completed")
async def delete_completed_jobs(
    req: DeleteCompletedRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    count = job_manager.delete_completed(req.job_ids)
    return {"deleted": count}


@jobs_router.delete("/{job_id}")
async def cancel_job(
    job_id: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    try:
        await job_manager.cancel(job_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not found")
    return {"detail": "Cancellation requested", "job_id": job_id}


app.include_router(jobs_router)

# ---------------------------------------------------------------------------
# /api/reports/{target}
# ---------------------------------------------------------------------------

reports_router = APIRouter(prefix="/api/reports", tags=["reports"])


_REPORT_EXCLUDE = {"wordlists"}
_REPORT_INDICATORS = {"subdomains.txt", "httpx.txt", "nuclei.txt", "nuclei.json", "screenshots"}


@reports_router.get("/")
async def list_report_targets(_: UserInDB = Depends(get_current_user)) -> list:
    """Return list of directories in DATA_DIR that contain scan results."""
    data_dir = Path(settings.DATA_DIR)
    targets: list[str] = []
    if data_dir.exists():
        for entry in sorted(data_dir.iterdir()):
            if entry.is_dir() and entry.name not in _REPORT_EXCLUDE:
                try:
                    if {f.name for f in entry.iterdir()} & _REPORT_INDICATORS:
                        targets.append(entry.name)
                except Exception:
                    pass
    return targets


def _target_dir(target: str) -> str:
    return os.path.join(settings.DATA_DIR, target)


def _assert_target(target: str) -> str:
    # Sanitise: only allow safe path components
    if ".." in target or "/" in target or "\\" in target:
        raise HTTPException(status_code=400, detail="Invalid target name")
    tdir = _target_dir(target)
    if not os.path.isdir(tdir):
        raise HTTPException(status_code=404, detail="Target directory not found")
    return tdir


@reports_router.get("/{target}/")
@reports_router.get("/{target}")
async def report_overview(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    structure: dict[str, Any] = {"target": target, "files": {}}
    for fname in os.listdir(tdir):
        fpath = os.path.join(tdir, fname)
        if os.path.isfile(fpath):
            structure["files"][fname] = os.path.getsize(fpath)
        elif os.path.isdir(fpath):
            subfiles = os.listdir(fpath)
            structure["files"][fname] = {
                "type": "directory",
                "count": len(subfiles),
                "files": subfiles[:100],
            }
    return structure


@reports_router.get("/{target}/subdomains")
async def report_subdomains(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    path = os.path.join(tdir, "subdomains.txt")
    if not os.path.exists(path):
        return {"subdomains": [], "count": 0}
    async with aiofiles.open(path, "r", encoding="utf-8", errors="replace") as f:
        content = await f.read()
    subs = [l.strip() for l in content.splitlines() if l.strip()]
    return {"subdomains": subs, "count": len(subs)}


@reports_router.get("/{target}/httpx")
async def report_httpx(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    path = os.path.join(tdir, "httpx.txt")
    if not os.path.exists(path):
        return {"hosts": [], "count": 0}
    async with aiofiles.open(path, "r", encoding="utf-8", errors="replace") as f:
        content = await f.read()
    hosts = [l.strip() for l in content.splitlines() if l.strip()]
    return {"hosts": hosts, "count": len(hosts)}


@reports_router.get("/{target}/nuclei")
async def report_nuclei(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    path = os.path.join(tdir, "nuclei.txt")
    json_path = os.path.join(tdir, "nuclei.json")

    findings: list[dict] = []
    severity_counts: dict[str, int] = {
        "critical": 0, "high": 0, "medium": 0, "low": 0, "info": 0
    }

    # Prefer JSON output
    if os.path.exists(json_path):
        try:
            async with aiofiles.open(json_path, "r", encoding="utf-8", errors="replace") as f:
                content = await f.read()
            for line in content.splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                    sev = entry.get("info", {}).get("severity", "info").lower()
                    findings.append({
                        "template": entry.get("template-id", ""),
                        "name": entry.get("info", {}).get("name", ""),
                        "severity": sev,
                        "host": entry.get("host", ""),
                        "matched": entry.get("matched-at", ""),
                        "timestamp": entry.get("timestamp", ""),
                    })
                    if sev in severity_counts:
                        severity_counts[sev] += 1
                except json.JSONDecodeError:
                    pass
        except Exception as exc:
            logger.warning("Failed to parse nuclei.json for %s: %s", target, exc)

    elif os.path.exists(path):
        async with aiofiles.open(path, "r", encoding="utf-8", errors="replace") as f:
            content = await f.read()
        for line in content.splitlines():
            line = line.strip()
            if not line:
                continue
            m = re.search(r"\[(critical|high|medium|low|info)\]", line, re.I)
            sev = m.group(1).lower() if m else "info"
            findings.append({"raw": line, "severity": sev})
            if sev in severity_counts:
                severity_counts[sev] += 1

    return {
        "findings": findings,
        "counts": severity_counts,
        "total": len(findings),
    }


@reports_router.get("/{target}/screenshots")
async def report_screenshots(
    target: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: UserInDB = Depends(get_current_user),
) -> dict:
    tdir = _assert_target(target)
    screenshots_dir = os.path.join(tdir, "screenshots")
    if not os.path.isdir(screenshots_dir):
        return {"screenshots": [], "total": 0, "page": page, "page_size": page_size}

    all_files = sorted(
        f for f in os.listdir(screenshots_dir)
        if f.lower().endswith((".png", ".jpg", ".jpeg", ".gif", ".webp"))
    )
    total = len(all_files)
    start = (page - 1) * page_size
    end = start + page_size
    page_files = all_files[start:end]

    return {
        "screenshots": page_files,
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": max(1, (total + page_size - 1) // page_size),
    }


@reports_router.get("/{target}/screenshots/{filename}")
async def serve_screenshot(
    target: str,
    filename: str,
    _: UserInDB = Depends(get_current_user_flexible),
) -> FileResponse:
    tdir = _assert_target(target)
    # Use pathlib.resolve() + relative_to() for robust path traversal prevention
    screenshots_dir = (Path(tdir) / "screenshots").resolve()
    try:
        fpath_obj = (screenshots_dir / filename).resolve()
        fpath_obj.relative_to(screenshots_dir)  # raises ValueError if outside directory
    except (ValueError, OSError):
        raise HTTPException(status_code=400, detail="Invalid filename")
    if not fpath_obj.is_file():
        raise HTTPException(status_code=404, detail="Screenshot not found")
    return FileResponse(str(fpath_obj))


@reports_router.get("/{target}/takeover")
async def report_takeover(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    path = os.path.join(tdir, "takeover_candidates.json")
    if not os.path.exists(path):
        return {"candidates": [], "count": 0}
    try:
        async with aiofiles.open(path, "r", encoding="utf-8") as f:
            data = json.loads(await f.read())
        return {"candidates": data, "count": len(data)}
    except Exception:
        return {"candidates": [], "count": 0}


@reports_router.get("/{target}/js-secrets")
async def report_js_secrets(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    path = os.path.join(tdir, "js_secrets.json")
    if not os.path.exists(path):
        return {"secrets": [], "count": 0}
    try:
        async with aiofiles.open(path, "r", encoding="utf-8") as f:
            data = json.loads(await f.read())
        return {"secrets": data, "count": len(data)}
    except Exception:
        return {"secrets": [], "count": 0}


@reports_router.get("/{target}/cloud-assets")
async def report_cloud_assets(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    path = os.path.join(tdir, "cloud_assets.json")
    if not os.path.exists(path):
        return {"assets": [], "count": 0}
    try:
        async with aiofiles.open(path, "r", encoding="utf-8") as f:
            data = json.loads(await f.read())
        return {"assets": data, "count": len(data)}
    except Exception:
        return {"assets": [], "count": 0}


@reports_router.get("/{target}/nmap-ports")
async def report_nmap_ports(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    """Parse nmap XML and return structured host/port data with service fingerprints."""
    import xml.etree.ElementTree as ET

    tdir = _assert_target(target)
    xml_path = os.path.join(tdir, "nmap", "scan.xml")
    if not os.path.exists(xml_path):
        return {"hosts": [], "total_ports": 0}
    try:
        tree = ET.parse(xml_path)
        root = tree.getroot()
        hosts = []
        total_ports = 0
        for host_el in root.findall("host"):
            state_el = host_el.find("status")
            if state_el is None or state_el.get("state") != "up":
                continue
            addr_el = host_el.find("address[@addrtype='ipv4']")
            if addr_el is None:
                addr_el = host_el.find("address")
            ip = addr_el.get("addr", "") if addr_el is not None else ""
            hn_el = host_el.find("hostnames/hostname")
            hostname = hn_el.get("name", "") if hn_el is not None else ""
            ports = []
            ports_el = host_el.find("ports")
            if ports_el is not None:
                for port_el in ports_el.findall("port"):
                    st = port_el.find("state")
                    if st is None or st.get("state") != "open":
                        continue
                    svc = port_el.find("service")
                    service   = svc.get("name", "")     if svc is not None else ""
                    product   = svc.get("product", "")  if svc is not None else ""
                    version   = svc.get("version", "")  if svc is not None else ""
                    extrainfo = svc.get("extrainfo", "") if svc is not None else ""
                    ports.append({
                        "port": int(port_el.get("portid", 0)),
                        "protocol": port_el.get("protocol", "tcp"),
                        "service": service,
                        "product": product,
                        "version": version,
                        "extrainfo": extrainfo,
                        "banner": f"{product} {version} {extrainfo}".strip(),
                    })
                    total_ports += 1
            hosts.append({"ip": ip, "hostname": hostname, "ports": ports})
        return {"hosts": hosts, "total_ports": total_ports}
    except Exception as exc:
        raise HTTPException(500, detail="Failed to parse nmap XML")


GRAPHQL_INTROSPECTION_QUERY = """
query IntrospectionQuery {
  __schema {
    queryType { name }
    mutationType { name }
    subscriptionType { name }
    types {
      kind name description
      fields(includeDeprecated: true) {
        name description
        args { name description type { kind name ofType { kind name } } defaultValue }
        type { kind name ofType { kind name ofType { kind name } } }
        isDeprecated deprecationReason
      }
      inputFields { name description type { kind name ofType { kind name } } defaultValue }
      interfaces { kind name }
      enumValues(includeDeprecated: true) { name description isDeprecated }
      possibleTypes { kind name }
    }
  }
}
"""


class GraphQLRequest(BaseModel):
    url: str
    headers: dict = {}
    auth_header: str = ""


@app.post("/api/tools/graphql-introspect")
async def graphql_introspect(
    req: GraphQLRequest, _: UserInDB = Depends(get_current_user)
) -> dict:
    """Send a GraphQL introspection query and return the schema."""
    import ipaddress
    import socket
    from urllib.parse import urlparse

    parsed = urlparse(req.url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(400, detail="Only http/https URLs allowed")
    try:
        ip_str = socket.gethostbyname(parsed.hostname or "")
    except Exception:
        # DNS resolution failed — treat unresolvable hostnames as potentially internal (fail-closed)
        raise HTTPException(400, detail="Cannot resolve hostname — may be internal (SSRF protection)")
    try:
        addr = ipaddress.ip_address(ip_str)
        if addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved or addr.is_multicast or (isinstance(addr, ipaddress.IPv6Address) and (addr == ipaddress.IPv6Address("::1") or str(addr).startswith("fc") or str(addr).startswith("fd") or str(addr).startswith("fe80"))):
            raise HTTPException(400, detail="Private/loopback/reserved addresses not allowed")
    except HTTPException:
        raise
    except ValueError:
        raise HTTPException(400, detail="Invalid resolved address")

    headers = {"Content-Type": "application/json"}
    if req.auth_header.strip():
        headers["Authorization"] = req.auth_header.strip()
    headers.update({k: v for k, v in req.headers.items() if k.lower() not in ("content-type",)})

    try:
        timeout = aiohttp.ClientTimeout(total=15)
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.post(
                req.url, json={"query": GRAPHQL_INTROSPECTION_QUERY}, headers=headers
            ) as resp:
                body = await resp.json(content_type=None)
                return {"status": resp.status, "data": body, "url": req.url}
    except Exception as exc:
        raise HTTPException(502, detail=f"GraphQL request failed: {str(exc)[:200]}")


class HttpReplayRequest(BaseModel):
    raw_request: str
    base_url: str = ""
    follow_redirects: bool = False
    timeout_s: int = 15


@app.post("/api/tools/http-replay")
async def http_replay(
    req: HttpReplayRequest, _: UserInDB = Depends(get_current_user)
) -> dict:
    """Parse a raw HTTP request text and replay it. SSRF-protected."""
    import ipaddress
    import socket
    import time
    from urllib.parse import urlparse, urljoin

    raw = req.raw_request.replace("\r\n", "\n")
    lines = raw.split("\n")
    if not lines:
        raise HTTPException(400, detail="Empty request")

    # Parse request line
    parts = lines[0].split(" ")
    if len(parts) < 2:
        raise HTTPException(400, detail="Invalid request line")
    method = parts[0].upper()
    path = parts[1]

    # Parse headers
    headers: dict[str, str] = {}
    body_lines: list[str] = []
    in_body = False
    host = ""
    for line in lines[1:]:
        if in_body:
            body_lines.append(line)
        elif line == "":
            in_body = True
        else:
            if ":" in line:
                k, _, v = line.partition(":")
                headers[k.strip()] = v.strip()
                if k.strip().lower() == "host":
                    host = v.strip()

    # Build URL
    if path.startswith("http://") or path.startswith("https://"):
        url = path
    elif req.base_url:
        url = urljoin(req.base_url.rstrip("/") + "/", path.lstrip("/"))
    elif host:
        scheme = "https" if "443" in host or headers.get("X-Forwarded-Proto", "") == "https" else "http"
        url = f"{scheme}://{host}{path}"
    else:
        raise HTTPException(400, detail="Cannot determine target URL — provide base_url or Host header")

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(400, detail="Only http/https allowed")
    try:
        ip_str = socket.gethostbyname(parsed.hostname or "")
    except Exception:
        raise HTTPException(400, detail="Cannot resolve hostname — may be internal (SSRF protection)")
    try:
        addr = ipaddress.ip_address(ip_str)
        if addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved or addr.is_multicast or (isinstance(addr, ipaddress.IPv6Address) and (addr == ipaddress.IPv6Address("::1") or str(addr).startswith("fc") or str(addr).startswith("fd") or str(addr).startswith("fe80"))):
            raise HTTPException(400, detail="Private/loopback/reserved addresses not allowed (SSRF protection)")
    except HTTPException:
        raise
    except ValueError:
        raise HTTPException(400, detail="Invalid resolved address")

    body_str = "\n".join(body_lines).strip()
    body_bytes = body_str.encode() if body_str else None

    try:
        timeout = aiohttp.ClientTimeout(total=req.timeout_s)
        start = time.monotonic()
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.request(
                method, url,
                headers={k: v for k, v in headers.items() if k.lower() != "content-length"},
                data=body_bytes,
                allow_redirects=req.follow_redirects,
                ssl=False,
            ) as resp:
                elapsed_ms = round((time.monotonic() - start) * 1000)
                resp_body = await resp.read()
                resp_text = resp_body.decode("utf-8", errors="replace")[:50_000]
                resp_headers = dict(resp.headers)
                return {
                    "status": resp.status,
                    "reason": resp.reason,
                    "headers": resp_headers,
                    "body": resp_text,
                    "elapsed_ms": elapsed_ms,
                    "url": str(resp.url),
                }
    except asyncio.TimeoutError:
        raise HTTPException(504, detail=f"Request timed out after {req.timeout_s}s")
    except Exception as exc:
        raise HTTPException(502, detail=f"Request failed: {str(exc)[:300]}")


class WhoisRequest(BaseModel):
    query: str  # domain or IP


@app.post("/api/tools/whois")
async def whois_lookup(req: WhoisRequest, _: UserInDB = Depends(get_current_user)) -> dict:
    """Raw WHOIS query via socket — IANA bootstrap then follow referral server."""
    import socket as _sock

    query = req.query.strip().lower()
    if not query:
        raise HTTPException(400, detail="query required")

    def _raw_whois(target: str, server: str) -> str:
        try:
            s = _sock.socket(_sock.AF_INET, _sock.SOCK_STREAM)
            s.settimeout(10)
            s.connect((server, 43))
            s.sendall((target + "\r\n").encode())
            buf = b""
            while True:
                chunk = s.recv(4096)
                if not chunk:
                    break
                buf += chunk
            s.close()
            return buf.decode("utf-8", errors="replace")
        except Exception as exc:
            raise HTTPException(502, detail=f"WHOIS to {server} failed: {exc}")

    loop = asyncio.get_event_loop()

    # First hit IANA to find the authoritative WHOIS server
    iana_raw = await loop.run_in_executor(None, _raw_whois, query, "whois.iana.org")

    referral_server: str | None = None
    for line in iana_raw.splitlines():
        lower = line.lower()
        if lower.startswith("refer:") or lower.startswith("whois:"):
            referral_server = line.split(":", 1)[1].strip()
            break

    if referral_server and referral_server != "whois.iana.org":
        registrar_raw = await loop.run_in_executor(None, _raw_whois, query, referral_server)
        return {"raw": registrar_raw, "server": referral_server, "iana_raw": iana_raw}

    return {"raw": iana_raw, "server": "whois.iana.org", "iana_raw": ""}


@reports_router.get("/{target}/commands")
async def report_commands(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    # Gather command lines from job logs stored in completed_jobs
    commands: list[str] = []
    for job_dict in job_manager.list_completed():
        if job_dict.get("target") == target:
            for log_entry in job_dict.get("logs", []):
                msg = log_entry.get("message", "")
                if msg.startswith("Running:"):
                    commands.append(msg)
    # Also from active jobs
    for job in job_manager.list_jobs():
        if job.target == target:
            for log_entry in job.logs:
                msg = log_entry.get("message", "")
                if msg.startswith("Running:"):
                    commands.append(msg)
    return {"commands": commands, "count": len(commands)}


@reports_router.get("/{target}/diff")
async def report_diff(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    """Return diff between the two most recent recon snapshots for this target."""
    tdir = _assert_target(target)
    curr_path = os.path.join(tdir, "snapshot.json")
    prev_path = os.path.join(tdir, "snapshot_prev.json")

    if not os.path.exists(curr_path):
        return {"has_diff": False, "reason": "No snapshot yet — run a scan first"}
    if not os.path.exists(prev_path):
        return {"has_diff": False, "reason": "Only one scan so far — run again to see diff"}

    try:
        with open(curr_path, "r", encoding="utf-8") as f:
            curr = json.load(f)
        with open(prev_path, "r", encoding="utf-8") as f:
            prev = json.load(f)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to read snapshots: {exc}")

    curr_subs = set(curr.get("subdomains", []))
    prev_subs = set(prev.get("subdomains", []))
    new_subs = sorted(curr_subs - prev_subs)
    removed_subs = sorted(prev_subs - curr_subs)

    curr_hosts = set(curr.get("hosts", []))
    prev_hosts = set(prev.get("hosts", []))
    new_hosts = sorted(curr_hosts - prev_hosts)
    removed_hosts = sorted(prev_hosts - curr_hosts)

    def _finding_key(f: dict) -> str:
        return f"{f.get('template','')}/{f.get('host','')}"

    curr_vulns = {_finding_key(f): f for f in curr.get("nuclei", [])}
    prev_vulns = {_finding_key(f): f for f in prev.get("nuclei", [])}
    new_vulns = [v for k, v in curr_vulns.items() if k not in prev_vulns]
    removed_vulns = [v for k, v in prev_vulns.items() if k not in curr_vulns]

    new_vulns.sort(key=lambda f: ["critical", "high", "medium", "low", "info"].index(f.get("severity", "info")) if f.get("severity", "info") in ["critical", "high", "medium", "low", "info"] else 99)
    removed_vulns.sort(key=lambda f: ["critical", "high", "medium", "low", "info"].index(f.get("severity", "info")) if f.get("severity", "info") in ["critical", "high", "medium", "low", "info"] else 99)

    return {
        "has_diff": True,
        "current_ts": curr.get("ts"),
        "prev_ts": prev.get("ts"),
        "subdomains": {
            "new": new_subs,
            "removed": removed_subs,
            "unchanged": len(curr_subs & prev_subs),
        },
        "hosts": {
            "new": new_hosts,
            "removed": removed_hosts,
            "unchanged": len(curr_hosts & prev_hosts),
        },
        "vulnerabilities": {
            "new": new_vulns,
            "removed": removed_vulns,
            "unchanged": len(curr_vulns) - len(new_vulns),
        },
    }


@reports_router.get("/{target}/export")
async def export_report(
    target: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    tdir = _assert_target(target)
    report: dict[str, Any] = {"target": target, "exported_at": datetime.now(timezone.utc).isoformat()}

    # Subdomains
    subs_path = os.path.join(tdir, "subdomains.txt")
    if os.path.exists(subs_path):
        async with aiofiles.open(subs_path, "r", encoding="utf-8", errors="replace") as f:
            content = await f.read()
        report["subdomains"] = [l.strip() for l in content.splitlines() if l.strip()]

    # Live hosts
    httpx_path = os.path.join(tdir, "httpx.txt")
    if os.path.exists(httpx_path):
        async with aiofiles.open(httpx_path, "r", encoding="utf-8", errors="replace") as f:
            content = await f.read()
        report["live_hosts"] = [l.strip() for l in content.splitlines() if l.strip()]

    # Nuclei findings (call internal logic directly)
    nuclei_data = await report_nuclei(target, _)  # _ is the current UserInDB, satisfies the dep
    report["nuclei"] = nuclei_data

    # Resolved hosts
    resolved_path = os.path.join(tdir, "resolved.txt")
    if os.path.exists(resolved_path):
        async with aiofiles.open(resolved_path, "r", encoding="utf-8", errors="replace") as f:
            content = await f.read()
        report["resolved"] = [l.strip() for l in content.splitlines() if l.strip()]

    # Screenshot count
    screenshots_dir = os.path.join(tdir, "screenshots")
    if os.path.isdir(screenshots_dir):
        report["screenshot_count"] = len([
            f for f in os.listdir(screenshots_dir)
            if f.lower().endswith((".png", ".jpg", ".jpeg"))
        ])

    return report


@reports_router.delete("/{target}")
async def delete_report_target(
    target: str,
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    tdir = _assert_target(target)
    import shutil
    shutil.rmtree(tdir, ignore_errors=True)
    log_action("report.delete", current_user.username, target=target)
    return {"deleted": target}


app.include_router(reports_router)

# ---------------------------------------------------------------------------
# /api/system
# ---------------------------------------------------------------------------

system_router = APIRouter(prefix="/api/system", tags=["system"])


@system_router.get("/stats")
async def system_stats(_: UserInDB = Depends(get_current_user)) -> dict:
    return get_stats()


@system_router.get("/tools")
async def system_tools(_: UserInDB = Depends(get_current_user)) -> dict:
    return check_tools()


class InstallRequest(BaseModel):
    pass  # No body needed; tool name is in the path


@system_router.post("/tools/{tool_name}/install")
async def install_tool(
    tool_name: str,
    _: UserInDB = Depends(require_admin),
) -> dict:
    success = await try_install(tool_name)
    return {"tool": tool_name, "success": success}


@system_router.get("/wordlist-info")
async def wordlist_info(
    path: str = Query(..., description="Path to a wordlist file"),
    preview_lines: int = Query(20, ge=1, le=100),
    _: UserInDB = Depends(get_current_user),
) -> dict:
    """Return line count and first N lines of a wordlist file."""
    import pathlib

    p = pathlib.Path(path).resolve()

    # Restrict reads to the wordlists directory.
    # Use relative_to() — safer than string prefix comparison which can be
    # tricked by paths like /data/wordlists-evil starting with /data/wordlists
    allowed = _WORDLISTS_DIR.resolve()
    try:
        p.relative_to(allowed)
    except ValueError:
        raise HTTPException(status_code=400, detail="Path must be inside the wordlists directory")

    if not p.exists():
        return {"exists": False, "path": path, "lines": 0, "preview": [], "size_bytes": 0}

    if not p.is_file():
        raise HTTPException(status_code=400, detail="Not a file")

    try:
        size = p.stat().st_size
        preview: list[str] = []
        total_lines = 0
        async with aiofiles.open(str(p), "r", encoding="utf-8", errors="replace") as f:
            async for line in f:
                total_lines += 1
                stripped = line.rstrip("\n\r")
                if stripped and len(preview) < preview_lines:
                    preview.append(stripped)

        return {
            "exists": True,
            "path": path,
            "lines": total_lines,
            "preview": preview,
            "size_bytes": size,
        }
    except Exception as exc:
        logger.warning("wordlist_info error: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to read wordlist file")


_WORDLISTS_DIR = Path(settings.DATA_DIR) / "wordlists"
_SAFE_NAME_RE = re.compile(r"[^\w\-. ]")
_MAX_WORDLIST_BYTES = 100 * 1024 * 1024  # 100 MB


@system_router.get("/wordlists")
async def list_wordlists(_: UserInDB = Depends(get_current_user)) -> list:
    _WORDLISTS_DIR.mkdir(parents=True, exist_ok=True)
    results = []
    for f in sorted(_WORDLISTS_DIR.iterdir()):
        if f.is_file():
            results.append({
                "name": f.name,
                "path": str(f),
                "size_bytes": f.stat().st_size,
            })
    return results


@system_router.post("/wordlists/upload")
async def upload_wordlist(
    file: UploadFile = File(...),
    _: UserInDB = Depends(get_current_user),
) -> dict:
    _WORDLISTS_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = _SAFE_NAME_RE.sub("_", file.filename or "wordlist.txt")
    if not safe_name:
        safe_name = "wordlist.txt"
    dest = _WORDLISTS_DIR / safe_name
    # Read up to limit + 1 to detect oversized uploads without buffering everything
    content = await file.read(_MAX_WORDLIST_BYTES + 1)
    if len(content) > _MAX_WORDLIST_BYTES:
        raise HTTPException(status_code=413, detail="Wordlist exceeds 100 MB limit")
    async with aiofiles.open(str(dest), "wb") as out:
        await out.write(content)
    return {
        "name": dest.name,
        "path": str(dest),
        "size_bytes": dest.stat().st_size,
    }


@system_router.delete("/wordlists/{filename}")
async def delete_wordlist(
    filename: str,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    safe_name = _SAFE_NAME_RE.sub("_", filename)
    dest = _WORDLISTS_DIR / safe_name
    if not dest.exists() or not dest.is_file():
        raise HTTPException(status_code=404, detail="Wordlist not found")
    # make sure it's inside _WORDLISTS_DIR (path traversal guard)
    if not str(dest.resolve()).startswith(str(_WORDLISTS_DIR.resolve())):
        raise HTTPException(status_code=400, detail="Invalid path")
    dest.unlink()
    return {"deleted": safe_name}


app.include_router(system_router)

# ---------------------------------------------------------------------------
# /api/monitors
# ---------------------------------------------------------------------------

monitors_router = APIRouter(prefix="/api/monitors", tags=["monitors"])


class AddMonitorRequest(BaseModel):
    name: str
    url: str
    interval_minutes: int = 60


@monitors_router.get("/")
async def list_monitors(_: UserInDB = Depends(get_current_user)) -> list[dict]:
    from dataclasses import asdict
    return [asdict(m) for m in monitor_manager.list_monitors()]


@monitors_router.post("/", status_code=201)
async def add_monitor(
    req: AddMonitorRequest, _: UserInDB = Depends(get_current_user)
) -> dict:
    from dataclasses import asdict
    mc = monitor_manager.add_monitor(req.name, req.url, req.interval_minutes)
    return asdict(mc)


@monitors_router.delete("/{monitor_id}", status_code=204)
async def remove_monitor(
    monitor_id: str, _: UserInDB = Depends(get_current_user)
) -> None:
    if not monitor_manager.remove_monitor(monitor_id):
        raise HTTPException(status_code=404, detail="Monitor not found")


@monitors_router.get("/{monitor_id}/status")
async def monitor_status(
    monitor_id: str, _: UserInDB = Depends(get_current_user)
) -> dict:
    from dataclasses import asdict
    mc = monitor_manager.get_status(monitor_id)
    if mc is None:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return asdict(mc)


app.include_router(monitors_router)

# ---------------------------------------------------------------------------
# /api/logs
# ---------------------------------------------------------------------------

logs_router = APIRouter(prefix="/api/logs", tags=["logs"])


@logs_router.get("/")
async def get_logs(
    source: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    _: UserInDB = Depends(get_current_user),
) -> dict:
    entries = list(_log_buffer)

    if source:
        entries = [e for e in entries if source.lower() in e.get("source", "").lower()]
    if level:
        entries = [e for e in entries if e.get("level", "").upper() == level.upper()]
    if search:
        entries = [e for e in entries if search.lower() in e.get("message", "").lower()]

    total = len(entries)
    paged = entries[offset: offset + limit]

    return {
        "logs": paged,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


app.include_router(logs_router)

# ---------------------------------------------------------------------------
# /api/settings
# ---------------------------------------------------------------------------

settings_router = APIRouter(prefix="/api/settings", tags=["settings"])


class UpdateSettingsRequest(BaseModel):
    MAX_WORKERS: Optional[int] = None
    CLEANUP_ENABLED: Optional[bool] = None
    CLEANUP_INTERVAL_HOURS: Optional[int] = None
    RETENTION_DAYS_SCREENSHOTS: Optional[int] = None
    RETENTION_DAYS_LOGS: Optional[int] = None
    CORS_ORIGINS: Optional[list[str]] = None


@settings_router.get("/")
async def get_settings(_: UserInDB = Depends(require_admin)) -> dict:
    return {
        "ALGORITHM": settings.ALGORITHM,
        "TOKEN_EXPIRE_MINUTES": settings.TOKEN_EXPIRE_MINUTES,
        "MAX_WORKERS": settings.MAX_WORKERS,
        "MAX_TOOL_WORKERS": settings.MAX_TOOL_WORKERS,
        "HOST": settings.HOST,
        "PORT": settings.PORT,
        "HTTPS": settings.HTTPS,
        "DATA_DIR": settings.DATA_DIR,
        "CLEANUP_ENABLED": settings.CLEANUP_ENABLED,
        "CLEANUP_INTERVAL_HOURS": settings.CLEANUP_INTERVAL_HOURS,
        "RETENTION_DAYS_SCREENSHOTS": settings.RETENTION_DAYS_SCREENSHOTS,
        "RETENTION_DAYS_LOGS": settings.RETENTION_DAYS_LOGS,
        "FRONTEND_DIR": settings.FRONTEND_DIR,
        "CORS_ORIGINS": settings.CORS_ORIGINS,
    }


@settings_router.put("/")
async def update_settings(
    req: UpdateSettingsRequest, _: UserInDB = Depends(require_admin)
) -> dict:
    """Update mutable runtime settings (changes are in-memory; restart to persist)."""
    if req.MAX_WORKERS is not None and req.MAX_WORKERS > 0:
        object.__setattr__(settings, "MAX_WORKERS", req.MAX_WORKERS)
    if req.CLEANUP_ENABLED is not None:
        object.__setattr__(settings, "CLEANUP_ENABLED", req.CLEANUP_ENABLED)
    if req.CLEANUP_INTERVAL_HOURS is not None and req.CLEANUP_INTERVAL_HOURS > 0:
        object.__setattr__(settings, "CLEANUP_INTERVAL_HOURS", req.CLEANUP_INTERVAL_HOURS)
    if req.RETENTION_DAYS_SCREENSHOTS is not None and req.RETENTION_DAYS_SCREENSHOTS > 0:
        object.__setattr__(settings, "RETENTION_DAYS_SCREENSHOTS", req.RETENTION_DAYS_SCREENSHOTS)
    if req.RETENTION_DAYS_LOGS is not None and req.RETENTION_DAYS_LOGS > 0:
        object.__setattr__(settings, "RETENTION_DAYS_LOGS", req.RETENTION_DAYS_LOGS)
    if req.CORS_ORIGINS is not None:
        object.__setattr__(settings, "CORS_ORIGINS", req.CORS_ORIGINS)

    return await get_settings(_)


app.include_router(settings_router)

# ---------------------------------------------------------------------------
# /api/personas
# ---------------------------------------------------------------------------

personas_router = APIRouter(prefix="/api/personas", tags=["personas"])


class GeneratePersonasRequest(BaseModel):
    country: str = "BR"
    sex: str = "random"
    min_age: int = 18
    max_age: int = 45
    qty: int = 1


@personas_router.get("/countries")
async def list_countries(_: UserInDB = Depends(get_current_user)) -> list[str]:
    return SUPPORTED_COUNTRIES


@personas_router.post("/generate", status_code=201)
async def api_generate_personas(
    req: GeneratePersonasRequest,
    _: UserInDB = Depends(get_current_user),
) -> list[dict]:
    try:
        return generate_personas(
            country=req.country,
            sex=req.sex,
            min_age=req.min_age,
            max_age=req.max_age,
            qty=req.qty,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


app.include_router(personas_router)
app.include_router(ai_router)
app.include_router(pdf_router)
app.include_router(ocr_router)
app.include_router(integrations_router)
app.include_router(notifications_router)
app.include_router(ssl_router)
app.include_router(programs_router)
app.include_router(sysreptor_router)
app.include_router(templates_router)
app.include_router(docx_router)
app.include_router(asn_router)

# ---------------------------------------------------------------------------
# /api/collab — Collaborative reports
# ---------------------------------------------------------------------------

collab_router = APIRouter(prefix="/api/collab", tags=["collab"])

def _collab_path() -> str:
    return os.path.join(settings.DATA_DIR, "collab_reports.json")

def _load_collab() -> list:
    p = _collab_path()
    if not os.path.exists(p):
        return []
    try:
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []

def _save_collab(reports: list) -> None:
    os.makedirs(settings.DATA_DIR, exist_ok=True)
    with open(_collab_path(), "w", encoding="utf-8") as f:
        json.dump(reports, f, indent=2)

class CollabReportCreate(BaseModel):
    title: str
    content: str = ""

class CollabReportUpdate(BaseModel):
    content: str
    title: Optional[str] = None

@collab_router.get("/")
async def list_collab_reports(user: UserInDB = Depends(get_current_user)) -> list:
    return _load_collab()

@collab_router.post("/", status_code=201)
async def create_collab_report(body: CollabReportCreate, user: UserInDB = Depends(get_current_user)) -> dict:
    reports = _load_collab()
    now = datetime.now(timezone.utc).isoformat()
    report = {
        "id": str(uuid.uuid4()),
        "title": body.title,
        "content": body.content,
        "created_by": user.username,
        "created_at": now,
        "updated_at": now,
        "updated_by": user.username,
        "version": 1,
    }
    reports.append(report)
    _save_collab(reports)
    return report

@collab_router.get("/{report_id}")
async def get_collab_report(report_id: str, _: UserInDB = Depends(get_current_user)) -> dict:
    for r in _load_collab():
        if r["id"] == report_id:
            return r
    raise HTTPException(status_code=404, detail="Report not found")

@collab_router.put("/{report_id}")
async def update_collab_report(
    report_id: str, body: CollabReportUpdate, user: UserInDB = Depends(require_pentester)
) -> dict:
    reports = _load_collab()
    for i, r in enumerate(reports):
        if r["id"] == report_id:
            reports[i]["content"] = body.content
            if body.title:
                reports[i]["title"] = body.title
            reports[i]["updated_at"] = datetime.now(timezone.utc).isoformat()
            reports[i]["updated_by"] = user.username
            reports[i]["version"] = r.get("version", 1) + 1
            _save_collab(reports)
            # Broadcast to all WebSocket clients
            await ws_manager.broadcast({
                "type": "collab_update",
                "report_id": report_id,
                "title": reports[i]["title"],
                "content": body.content,
                "updated_by": user.username,
                "updated_at": reports[i]["updated_at"],
                "version": reports[i]["version"],
            })
            return reports[i]
    raise HTTPException(status_code=404, detail="Report not found")

@collab_router.delete("/{report_id}", status_code=204)
async def delete_collab_report(report_id: str, _: UserInDB = Depends(require_admin)) -> None:
    reports = [r for r in _load_collab() if r["id"] != report_id]
    _save_collab(reports)

app.include_router(collab_router)

# ---------------------------------------------------------------------------
# /ws WebSocket endpoint
# ---------------------------------------------------------------------------


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, token: Optional[str] = Query(None)) -> None:
    # Authenticate before accepting the connection
    from auth import decode_token, get_user
    try:
        if not token:
            await ws.close(code=4001)
            return
        payload = decode_token(token)
        username = payload.get("sub")
        user = get_user(username) if username else None
        if not user or not user.active:
            await ws.close(code=4001)
            return
    except Exception:
        await ws.close(code=4001)
        return

    await ws_manager.connect(ws)
    logger.debug("WebSocket client connected: %s", ws.client)

    async def stats_broadcaster() -> None:
        while True:
            try:
                stats = get_stats()
                tools = check_tools()
                await ws.send_json({
                    "type": "stats",
                    "stats": stats,
                    "tools": tools,
                    "ts": datetime.now(timezone.utc).isoformat(),
                })
            except Exception:
                break
            await asyncio.sleep(3)

    # Send initial state immediately
    try:
        stats = get_stats()
        tools = check_tools()
        await ws.send_json({
            "type": "init",
            "stats": stats,
            "tools": tools,
            "jobs": [job_to_dict(j) for j in job_manager.list_jobs()],
            "ts": datetime.now(timezone.utc).isoformat(),
        })
    except Exception as exc:
        logger.debug("Failed to send WS init message: %s", exc)

    broadcaster_task = asyncio.create_task(stats_broadcaster())

    try:
        while True:
            try:
                data = await asyncio.wait_for(ws.receive_json(), timeout=30)
            except asyncio.TimeoutError:
                # Send keepalive ping
                try:
                    await ws.send_json({"type": "ping"})
                except Exception:
                    break
                continue

            if isinstance(data, dict):
                msg_type = data.get("type")
                if msg_type == "ping":
                    await ws.send_json({"type": "pong"})
                elif msg_type == "subscribe_job":
                    job_id = data.get("job_id")
                    if job_id:
                        job = job_manager.get_job(job_id)
                        if job:
                            await ws.send_json({
                                "type": "job_update",
                                "job": job_to_dict(job),
                            })
    except WebSocketDisconnect:
        logger.debug("WebSocket client disconnected: %s", ws.client)
    except Exception as exc:
        logger.debug("WebSocket error: %s", exc)
    finally:
        broadcaster_task.cancel()
        ws_manager.disconnect(ws)


# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok", "ts": datetime.now(timezone.utc).isoformat()}


# ---------------------------------------------------------------------------
# Static files (React SPA)
# ---------------------------------------------------------------------------

if os.path.isdir(settings.FRONTEND_DIR):
    app.mount(
        "/",
        StaticFiles(directory=settings.FRONTEND_DIR, html=True),
        name="static",
    )
    logger.info("Serving static files from: %s", settings.FRONTEND_DIR)


# ---------------------------------------------------------------------------
# Self-signed certificate generation
# ---------------------------------------------------------------------------


def _generate_self_signed_cert(cert_path: str, key_path: str) -> None:
    """Generate a self-signed TLS certificate using openssl subprocess."""
    import subprocess

    os.makedirs(os.path.dirname(cert_path) or ".", exist_ok=True)
    logger.warning("Generating self-signed certificate at %s", cert_path)

    cmd = [
        "openssl", "req", "-x509",
        "-newkey", "rsa:4096",
        "-keyout", key_path,
        "-out", cert_path,
        "-days", "365",
        "-nodes",
        "-subj", "/CN=pentest-arsenal/O=PentestArsenal/C=US",
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if result.returncode != 0:
        raise RuntimeError(
            f"openssl failed (rc={result.returncode}): {result.stderr}"
        )
    logger.info("Self-signed certificate generated at %s", cert_path)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------


if __name__ == "__main__":
    import uvicorn

    # Ensure Go-installed recon tools are discoverable on all platforms
    _go_bin_candidates = [
        os.path.expanduser("~/go/bin"),         # Linux/Mac/Windows default GOPATH
        os.path.join(os.environ.get("GOPATH", ""), "bin"),
        r"C:\Users\\" + os.environ.get("USERNAME", "") + r"\go\bin",  # Windows explicit
    ]
    for _p in _go_bin_candidates:
        if _p and os.path.isdir(_p) and _p not in os.environ.get("PATH", ""):
            os.environ["PATH"] = _p + os.pathsep + os.environ.get("PATH", "")
    # Nmap on Windows
    for _np in [r"C:\Program Files (x86)\Nmap", r"C:\Program Files\Nmap"]:
        if os.path.isdir(_np) and _np not in os.environ.get("PATH", ""):
            os.environ["PATH"] = _np + os.pathsep + os.environ.get("PATH", "")

    ssl_opts: dict[str, str] = {}

    if settings.HTTPS:
        cert = settings.SSL_CERT
        key = settings.SSL_KEY
        if not os.path.exists(cert):
            try:
                _generate_self_signed_cert(cert, key)
            except Exception as exc:
                logger.error("Failed to generate SSL cert: %s", exc)
                logger.warning("Falling back to HTTP")
                settings_https_off = True
            else:
                settings_https_off = False
        else:
            settings_https_off = False

        if not settings_https_off:
            ssl_opts = {"ssl_keyfile": key, "ssl_certfile": cert}

    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False,
        log_level="info",
        **ssl_opts,
    )
