"""
SSL/TLS analyzer for PentestArsenal.
Connects to a host:port, retrieves certificate and TLS metadata.
"""
from __future__ import annotations

import asyncio
import socket
import ssl
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import UserInDB, get_current_user

ssl_router = APIRouter(prefix="/api/ssl", tags=["ssl"])

# ---------------------------------------------------------------------------
# Schema
# ---------------------------------------------------------------------------

class SslScanRequest(BaseModel):
    host: str
    port: int = 443


# ---------------------------------------------------------------------------
# Core analysis (runs in executor — blocking SSL/socket calls)
# ---------------------------------------------------------------------------

_WEAK_CIPHERS = {
    "RC4", "DES", "3DES", "EXPORT", "NULL", "ANON", "MD5", "SHA1"
}

_TLS_VERSIONS = {
    "TLSv1":   {"score": 40, "label": "TLS 1.0 — obsoleto, vulnerável a POODLE/BEAST"},
    "TLSv1.1": {"score": 60, "label": "TLS 1.1 — obsoleto, deprecated por RFC 8996"},
    "TLSv1.2": {"score": 80, "label": "TLS 1.2 — aceitável"},
    "TLSv1.3": {"score": 100, "label": "TLS 1.3 — ótimo"},
}


def _analyze_sync(host: str, port: int) -> dict:
    # ── Certificate info ──────────────────────────────────────────────────────
    ctx = ssl.create_default_context()
    ctx.check_hostname = True
    ctx.verify_mode = ssl.CERT_REQUIRED

    issues: list[dict] = []
    cert_info: dict = {}
    tls_version = ""
    cipher_name = ""
    cipher_bits = 0

    try:
        with socket.create_connection((host, port), timeout=10) as raw_sock:
            with ctx.wrap_socket(raw_sock, server_hostname=host) as tls_sock:
                cert = tls_sock.getpeercert()
                tls_version = tls_sock.version() or ""
                cipher = tls_sock.cipher()
                cipher_name = cipher[0] if cipher else ""
                cipher_bits = cipher[2] if cipher else 0

                # Subject / Issuer
                subject = dict(x[0] for x in cert.get("subject", []))
                issuer  = dict(x[0] for x in cert.get("issuer", []))

                # SAN
                sans = [v for t, v in cert.get("subjectAltName", []) if t == "DNS"]

                # Validity
                not_before_raw = cert.get("notBefore", "")
                not_after_raw  = cert.get("notAfter", "")
                fmt = "%b %d %H:%M:%S %Y %Z"
                now = datetime.now(timezone.utc)

                not_before = None
                not_after  = None
                try:
                    not_before = datetime.strptime(not_before_raw, fmt).replace(tzinfo=timezone.utc)
                    not_after  = datetime.strptime(not_after_raw, fmt).replace(tzinfo=timezone.utc)
                except Exception:
                    pass

                days_left = (not_after - now).days if not_after else None

                cert_info = {
                    "subject_cn": subject.get("commonName", ""),
                    "issuer_cn":  issuer.get("commonName", ""),
                    "issuer_org": issuer.get("organizationName", ""),
                    "san":        sans,
                    "not_before": not_before.isoformat() if not_before else not_before_raw,
                    "not_after":  not_after.isoformat()  if not_after  else not_after_raw,
                    "days_until_expiry": days_left,
                    "serial": cert.get("serialNumber", ""),
                }

                # Issues: expiry
                if days_left is not None:
                    if days_left < 0:
                        issues.append({"severity": "critical", "msg": "Certificado EXPIRADO"})
                    elif days_left < 14:
                        issues.append({"severity": "high", "msg": f"Certificado expira em {days_left} dias"})
                    elif days_left < 30:
                        issues.append({"severity": "medium", "msg": f"Certificado expira em {days_left} dias"})

    except ssl.SSLCertVerificationError as exc:
        issues.append({"severity": "high", "msg": f"Falha na verificação do certificado: {exc}"})
        # Re-try without verification to gather info
        ctx2 = ssl.create_default_context()
        ctx2.check_hostname = False
        ctx2.verify_mode = ssl.CERT_NONE
        try:
            with socket.create_connection((host, port), timeout=10) as raw_sock2:
                with ctx2.wrap_socket(raw_sock2, server_hostname=host) as tls_sock2:
                    tls_version = tls_sock2.version() or ""
                    cipher = tls_sock2.cipher()
                    cipher_name = cipher[0] if cipher else ""
                    cipher_bits = cipher[2] if cipher else 0
        except Exception:
            pass
    except ssl.SSLError as exc:
        issues.append({"severity": "high", "msg": f"SSL error: {exc}"})
    except (socket.timeout, ConnectionRefusedError, OSError) as exc:
        raise HTTPException(status_code=502, detail=f"Não foi possível conectar a {host}:{port} — {exc}")

    # ── TLS version issues ────────────────────────────────────────────────────
    if tls_version:
        ver_info = _TLS_VERSIONS.get(tls_version)
        if ver_info and ver_info["score"] < 80:
            issues.append({"severity": "high" if ver_info["score"] < 60 else "medium", "msg": ver_info["label"]})

    # ── Cipher issues ──────────────────────────────────────────────────────────
    cipher_upper = cipher_name.upper()
    for weak in _WEAK_CIPHERS:
        if weak in cipher_upper:
            issues.append({"severity": "high", "msg": f"Cipher fraco: {cipher_name}"})
            break

    if cipher_bits and cipher_bits < 128:
        issues.append({"severity": "high", "msg": f"Key size fraco: {cipher_bits} bits"})

    # ── HSTS check (quick HTTP header probe) ─────────────────────────────────
    hsts_present = False
    try:
        import urllib.request
        req = urllib.request.Request(
            f"https://{host}:{port}/",
            headers={"User-Agent": "PentestArsenal/2.0"},
        )
        ctx_probe = ssl.create_default_context()
        ctx_probe.check_hostname = False
        ctx_probe.verify_mode = ssl.CERT_NONE
        with urllib.request.urlopen(req, context=ctx_probe, timeout=5) as resp:
            hsts_present = bool(resp.headers.get("strict-transport-security"))
    except Exception:
        pass

    if not hsts_present:
        issues.append({"severity": "medium", "msg": "HSTS ausente (Strict-Transport-Security)"})

    # ── Score ──────────────────────────────────────────────────────────────────
    score = _TLS_VERSIONS.get(tls_version, {}).get("score", 50) if tls_version else 0
    if issues:
        crit_cnt = sum(1 for i in issues if i["severity"] == "critical")
        high_cnt = sum(1 for i in issues if i["severity"] == "high")
        score = max(0, score - crit_cnt * 30 - high_cnt * 15)

    return {
        "host": host,
        "port": port,
        "tls_version": tls_version,
        "cipher": cipher_name,
        "cipher_bits": cipher_bits,
        "hsts": hsts_present,
        "score": min(score, 100),
        "grade": "A" if score >= 90 else "B" if score >= 75 else "C" if score >= 60 else "D" if score >= 40 else "F",
        "certificate": cert_info,
        "issues": issues,
    }


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@ssl_router.post("/analyze")
async def ssl_analyze(
    req: SslScanRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    import re
    # Validate hostname — allow only safe chars
    if not re.match(r"^[a-zA-Z0-9.\-]{1,253}$", req.host):
        raise HTTPException(status_code=400, detail="Hostname inválido")
    if not (1 <= req.port <= 65535):
        raise HTTPException(status_code=400, detail="Porta inválida")

    loop = asyncio.get_event_loop()
    try:
        result = await asyncio.wait_for(
            loop.run_in_executor(None, _analyze_sync, req.host, req.port),
            timeout=20,
        )
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Timeout ao conectar ao host")
    return result
