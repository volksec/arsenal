"""
SysReptor integration module for PentestArsenal Backend.

Provides:
  - Format converters: PA JSON <-> SysReptor JSON/ZIP
  - API proxy: communicates with a user-configured SysReptor instance
  - Sync engine: computes diffs between local PA findings and remote SysReptor findings

Exports:
  sysreptor_router  (prefix="/api/sysreptor")
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import logging
import os
import re
import time
import uuid
import zipfile
from collections import deque
from datetime import datetime, timezone
from typing import Any, Optional

import aiohttp
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from auth import UserInDB, get_current_user, require_admin
from config import settings

logger = logging.getLogger(__name__)

sysreptor_router = APIRouter(prefix="/api/sysreptor", tags=["sysreptor"])

# ---------------------------------------------------------------------------
# Config helpers
# ---------------------------------------------------------------------------

_SR_URL_ATTR = "SYSREPTOR_URL"
_SR_TOKEN_ATTR = "SYSREPTOR_API_TOKEN"


def _sr_url() -> str:
    return (getattr(settings, _SR_URL_ATTR, "") or "").rstrip("/")


def _sr_token() -> str:
    return getattr(settings, _SR_TOKEN_ATTR, "") or ""


def _sr_configured() -> bool:
    return bool(_sr_url() and _sr_token())


def _sr_headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {_sr_token()}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }


# ---------------------------------------------------------------------------
# Rate limiting (sliding window, per user, in-memory)
# ---------------------------------------------------------------------------

_RATE_WINDOW_SECONDS = 60
_RATE_MAX_REQUESTS = 20
_rate: dict[str, deque] = {}


def _check_rate_limit(user_id: str) -> None:
    """Raise HTTP 429 if the user has exceeded the rate limit."""
    now = time.monotonic()
    window = _rate.setdefault(user_id, deque())

    # Prune entries older than the window
    while window and (now - window[0]) > _RATE_WINDOW_SECONDS:
        window.popleft()

    if len(window) >= _RATE_MAX_REQUESTS:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded: max 20 import/export requests per minute",
        )
    window.append(now)


# ---------------------------------------------------------------------------
# UID helper
# ---------------------------------------------------------------------------


def _new_pa_uid() -> str:
    ts = hex(int(time.time() * 1000))[2:]
    rand = uuid.uuid4().hex[:8]
    return f"{ts}{rand}"


# ---------------------------------------------------------------------------
# Converter helpers
# ---------------------------------------------------------------------------

_CVE_RE = re.compile(r"CVE-\d{4}-\d{4,7}", re.IGNORECASE)

# CVSS v3 base score lookup table for fast approximation via AV/AC/PR/UI/S/C/I/A
# We implement a simplified numeric extractor for the common vector substrings.

_SEVERITY_THRESHOLDS = [
    (9.0, "critical"),
    (7.0, "high"),
    (4.0, "medium"),
    (0.1, "low"),
    (0.0, "info"),
]


def cvss_to_severity(cvss_string: str) -> str:
    """
    Extract a PA severity label from a CVSS string.

    Accepts:
    - A plain float/int score: "9.8", "7.5", "0"
    - A CVSS v3 vector: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"
      (approximated via metric weights; exact computation not strictly required)
    - Empty / invalid → "medium"
    """
    if not cvss_string:
        return "medium"

    s = cvss_string.strip()

    # Try direct numeric score first
    try:
        score = float(s)
        return _score_to_severity(score)
    except ValueError:
        pass

    # Try to extract score from CVSS vector using a well-known approximation.
    # For CVSS:3.x vectors we use a lookup against known metric weights.
    if "/AV:" in s.upper():
        score = _approximate_cvss3_score(s)
        if score is not None:
            return _score_to_severity(score)

    return "medium"


def _score_to_severity(score: float) -> str:
    for threshold, label in _SEVERITY_THRESHOLDS:
        if score >= threshold:
            return label
    return "info"


def _approximate_cvss3_score(vector: str) -> Optional[float]:
    """
    Approximate a CVSS 3.x base score from a vector string.

    Uses the official CVSS 3.1 formula (ISS/Impact/Exploitability sub-scores).
    Returns None if the vector cannot be parsed.

    Reference: https://www.first.org/cvss/specification-document (CVSS v3.1 §7.1)
    """
    try:
        upper = vector.upper()

        def _get(prefix: str) -> str:
            idx = upper.find(prefix)
            if idx == -1:
                return ""
            # metric value is the character(s) right after prefix until next "/"
            rest = upper[idx + len(prefix):]
            return rest.split("/")[0]

        av_map = {"N": 0.85, "A": 0.62, "L": 0.55, "P": 0.2}
        ac_map = {"L": 0.77, "H": 0.44}
        pr_s_map = {"N": 0.85, "L": 0.68, "H": 0.50}    # Scope Unchanged
        pr_c_map = {"N": 0.85, "L": 0.50, "H": 0.41}     # Scope Changed
        ui_map = {"N": 0.85, "R": 0.62}
        cia_map = {"N": 0.00, "L": 0.22, "H": 0.56}
        s_map = {"U": False, "C": True}

        av = av_map.get(_get("/AV:"), None)
        ac = ac_map.get(_get("/AC:"), None)
        scope_changed = s_map.get(_get("/S:"), None)
        ui = ui_map.get(_get("/UI:"), None)
        c = cia_map.get(_get("/C:"), None)
        i = cia_map.get(_get("/I:"), None)
        a = cia_map.get(_get("/A:"), None)
        pr_raw = _get("/PR:")

        if scope_changed is None:
            return None
        pr = (pr_c_map if scope_changed else pr_s_map).get(pr_raw, None)

        if None in (av, ac, pr, ui, c, i, a):
            return None

        # ISCBase
        isc_base = 1.0 - (1.0 - c) * (1.0 - i) * (1.0 - a)
        if scope_changed:
            impact = 7.52 * (isc_base - 0.029) - 3.25 * ((isc_base - 0.02) ** 15)
        else:
            impact = 6.42 * isc_base

        if impact <= 0:
            return 0.0

        exploitability = 8.22 * av * ac * pr * ui

        if not scope_changed:
            raw = min(impact + exploitability, 10)
        else:
            raw = min(1.08 * (impact + exploitability), 10)

        # Round up to 1 decimal
        import math
        score = math.ceil(raw * 10) / 10
        return score
    except Exception:
        return None


# Status mappings
_SR_TO_PA_STATUS: dict[str, str] = {
    "in_progress": "open",
    "in_review": "triaged",
    "needs_fix": "confirmed",
    "resolved": "resolved",
    "excluded": "informational",
}

_PA_TO_SR_STATUS: dict[str, str] = {v: k for k, v in _SR_TO_PA_STATUS.items()}
# informational maps to excluded; open maps to in_progress
_PA_TO_SR_STATUS["informational"] = "excluded"
_PA_TO_SR_STATUS["open"] = "in_progress"


def severity_to_sysreptor_status(pa_status: str) -> str:
    """Map PA status to SysReptor status."""
    return _PA_TO_SR_STATUS.get(pa_status.lower(), "in_progress")


def sysreptor_status_to_pa(sr_status: str) -> str:
    """Map SysReptor status to PA status."""
    return _SR_TO_PA_STATUS.get(sr_status.lower(), "open")


def _extract_cves(text: str) -> list[str]:
    """Extract all CVE-NNNN-NNNNN patterns from text."""
    return list(dict.fromkeys(m.upper() for m in _CVE_RE.findall(text)))


def _parse_cwes(cwe_str: str) -> list[str]:
    """
    Parse a CWE string that may contain multiple CWEs separated by comma/space.
    Returns a list like ["CWE-79", "CWE-89"].
    """
    if not cwe_str:
        return []
    # Split on comma, semicolon, or whitespace
    parts = re.split(r"[,;\s]+", cwe_str.strip())
    result = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        # Normalize to CWE-NNN format
        upper = p.upper()
        if re.match(r"^CWE-\d+$", upper):
            result.append(upper)
        elif re.match(r"^\d+$", p):
            result.append(f"CWE-{p}")
        else:
            result.append(p)
    return result


def _guess_scope_from_tags(tags: list[str]) -> str:
    """Guess PA scope from SysReptor tags."""
    scope_keywords = {
        "web": "web",
        "api": "api",
        "mobile": "mobile",
        "cloud": "cloud",
        "infra": "infra",
        "infrastructure": "infra",
        "red-team": "red-team",
        "redteam": "red-team",
        "audit": "audit",
    }
    for tag in tags:
        lower = tag.lower()
        for kw, scope in scope_keywords.items():
            if kw in lower:
                return scope
    return "web"


def sysreptor_finding_to_pa(sr_finding: dict, project_id: str = "") -> dict:
    """Convert a SysReptor finding dict to PA format."""
    data = sr_finding.get("data") or {}

    # Collect all text for CVE extraction
    all_text = " ".join(str(v) for v in [
        data.get("description", ""),
        data.get("short_description", ""),
        data.get("impact", ""),
        data.get("recommendation", ""),
        data.get("summary", ""),
        sr_finding.get("cvss", ""),
    ])
    cves = _extract_cves(all_text)

    # References: SysReptor stores as a list
    refs_list: list = data.get("references") or []
    if isinstance(refs_list, list):
        references = "\n".join(str(r) for r in refs_list if r)
    else:
        references = str(refs_list)

    # Affected components
    affected = data.get("affected_components") or []
    if isinstance(affected, list):
        affected_component = ", ".join(str(c) for c in affected if c)
    else:
        affected_component = str(affected)

    return {
        "id": _new_pa_uid(),
        "title": data.get("title") or sr_finding.get("title") or "Untitled",
        "targetId": "",
        "targetName": "",
        "scope": _guess_scope_from_tags(sr_finding.get("tags") or []),
        "severity": cvss_to_severity(sr_finding.get("cvss") or ""),
        "status": sysreptor_status_to_pa(sr_finding.get("status") or "in_progress"),
        "cvss": sr_finding.get("cvss") or "",
        "cves": cves,
        "cwes": _parse_cwes(sr_finding.get("cwe") or ""),
        "vulnType": "",
        "vulnTypeCustom": "",
        "url": "",
        "affectedComponent": affected_component,
        "environment": "prod",
        "description": data.get("description") or "",
        "reproSteps": data.get("short_description") or "",
        "impact": data.get("impact") or "",
        "remediation": data.get("recommendation") or "",
        "references": references,
        "pocImages": [],
        "notes": data.get("summary") or "",
        "createdAt": sr_finding.get("created") or datetime.now(timezone.utc).isoformat(),
        "updatedAt": sr_finding.get("updated") or datetime.now(timezone.utc).isoformat(),
        # Custom tracking fields
        "sysreptor_id": sr_finding.get("id") or "",
        "sysreptor_project_id": project_id,
    }


def pa_finding_to_sysreptor(pa_finding: dict) -> dict:
    """Convert a PA finding dict to SysReptor format."""
    refs_raw = pa_finding.get("references") or ""
    if isinstance(refs_raw, list):
        references = refs_raw
    else:
        references = [r.strip() for r in refs_raw.splitlines() if r.strip()]

    affected_raw = pa_finding.get("affectedComponent") or ""
    affected_components: list[str] = [affected_raw] if affected_raw else []

    cwes = pa_finding.get("cwes") or []
    cwe = cwes[0] if cwes else ""

    return {
        "id": pa_finding.get("sysreptor_id") or str(uuid.uuid4()),
        "created": pa_finding.get("createdAt") or datetime.now(timezone.utc).isoformat(),
        "updated": pa_finding.get("updatedAt") or datetime.now(timezone.utc).isoformat(),
        "status": severity_to_sysreptor_status(pa_finding.get("status") or "open"),
        "cvss": pa_finding.get("cvss") or "",
        "cwe": cwe,
        "order": 1,
        "data": {
            "title": pa_finding.get("title") or "Untitled",
            "short_description": pa_finding.get("reproSteps") or "",
            "description": pa_finding.get("description") or "",
            "impact": pa_finding.get("impact") or "",
            "recommendation": pa_finding.get("remediation") or "",
            "references": references,
            "affected_components": affected_components,
            "summary": pa_finding.get("notes") or "",
        },
    }


# ---------------------------------------------------------------------------
# MIME / image validation
# ---------------------------------------------------------------------------

_IMAGE_MAGIC: list[tuple[bytes, str]] = [
    (b"\x89PNG\r\n\x1a\n", "png"),
    (b"\xff\xd8\xff", "jpg"),
    (b"GIF87a", "gif"),
    (b"GIF89a", "gif"),
    (b"RIFF", "webp"),   # We'll handle the WEBP sub-check separately
    (b"WEBP", "webp"),
]

_ALLOWED_IMAGE_EXTS = {"png", "jpg", "jpeg", "gif", "webp"}


def _detect_image_mime(data: bytes) -> Optional[str]:
    """
    Detect image type from magic bytes.
    Returns extension string ('png', 'jpg', 'gif', 'webp') or None if not recognised.
    """
    if not data:
        return None
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    # WEBP: "RIFF????WEBP"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def _validate_image_bytes(data: bytes) -> str:
    """
    Validate that `data` represents an allowed image type.
    Returns the extension string.
    Raises HTTPException 400 if invalid.
    """
    ext = _detect_image_mime(data)
    if ext is None:
        raise HTTPException(
            status_code=400,
            detail="Invalid image data: unsupported or non-image file format",
        )
    return ext


# ---------------------------------------------------------------------------
# ZIP path traversal guard
# ---------------------------------------------------------------------------


def _safe_zip_name(name: str) -> bool:
    """
    Return True if the zip entry name is safe (no path traversal).
    Rejects:
    - Names containing '..'
    - Absolute paths (starting with / or drive letter like C:/)
    """
    if ".." in name:
        return False
    # Reject absolute paths
    if name.startswith("/") or name.startswith("\\"):
        return False
    if len(name) >= 2 and name[1] == ":":
        return False
    return True


def _assert_safe_zip_entry(name: str) -> None:
    """Raise ValueError if a zip entry name is unsafe."""
    if not _safe_zip_name(name):
        raise ValueError(f"Unsafe zip entry name rejected: {name!r}")


# ---------------------------------------------------------------------------
# ZIP export helpers
# ---------------------------------------------------------------------------


def _build_export_zip(
    sr_findings: list[dict],
    project: dict,
    pa_findings: list[dict],
) -> bytes:
    """
    Build an in-memory ZIP containing:
      project.json
      findings/{finding_id}.json
      assets/{sha256}.{ext}  (deduplicated images from pocImages)
    """
    buf = io.BytesIO()
    seen_hashes: dict[str, str] = {}  # hash -> ext
    warnings: list[str] = []

    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        # Write project.json
        zf.writestr("project.json", json.dumps(project, indent=2))

        for finding, pa in zip(sr_findings, pa_findings):
            fid = finding.get("id") or _new_pa_uid()
            safe_id = re.sub(r"[^a-zA-Z0-9_\-]", "_", str(fid))
            zf.writestr(
                f"findings/{safe_id}.json",
                json.dumps(finding, indent=2),
            )

            # Handle pocImages
            for img_data_url in pa.get("pocImages") or []:
                try:
                    if "," in img_data_url:
                        b64_part = img_data_url.split(",", 1)[1]
                    else:
                        b64_part = img_data_url
                    img_bytes = base64.b64decode(b64_part)
                    ext = _validate_image_bytes(img_bytes)
                    digest = hashlib.sha256(img_bytes).hexdigest()
                    if digest not in seen_hashes:
                        seen_hashes[digest] = ext
                        zf.writestr(f"assets/{digest}.{ext}", img_bytes)
                except HTTPException as exc:
                    warnings.append(f"Skipped invalid image in finding {fid}: {exc.detail}")
                except Exception as exc:
                    warnings.append(f"Skipped image in finding {fid}: {exc}")

    return buf.getvalue()


# ---------------------------------------------------------------------------
# Pydantic request models
# ---------------------------------------------------------------------------


class SysReptorConfigRequest(BaseModel):
    url: str
    api_token: str


class ImportJsonRequest(BaseModel):
    findings: list[dict]
    project: Optional[dict] = None


class ExportJsonRequest(BaseModel):
    findings: list[dict]
    project_name: str = "PentestArsenal Export"
    metadata: Optional[dict] = None


class ExportZipRequest(BaseModel):
    findings: list[dict]
    project_name: str = "PentestArsenal Export"
    metadata: Optional[dict] = None


class ExportPushRequest(BaseModel):
    project_id: Optional[str] = None
    findings: list[dict]
    project_name: str = "PentestArsenal Export"


class ImportPullRequest(BaseModel):
    project_id: str


class SyncRequest(BaseModel):
    project_id: str
    local_findings: list[dict]
    mode: str = "pull"  # "pull" | "push" | "merge"


# ---------------------------------------------------------------------------
# Endpoints — Status & Config
# ---------------------------------------------------------------------------


@sysreptor_router.get("/status")
async def sysreptor_status(_: UserInDB = Depends(get_current_user)) -> dict:
    """Check connectivity to the configured SysReptor instance."""
    url = _sr_url()
    token = _sr_token()

    if not (url and token):
        return {"connected": False, "url": url, "version": None}

    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{url}/api/v1/utils/settings/",
                headers=_sr_headers(),
                timeout=aiohttp.ClientTimeout(total=3),
            ) as resp:
                if resp.status < 300:
                    try:
                        body = await resp.json()
                        version = body.get("version") or body.get("server_version")
                    except Exception:
                        version = None
                    return {"connected": True, "url": url, "version": version}
                return {"connected": False, "url": url, "version": None}
    except Exception as exc:
        logger.debug("SysReptor status check failed: %s", exc)
        return {"connected": False, "url": url, "version": None}


@sysreptor_router.get("/config")
async def get_sysreptor_config(_: UserInDB = Depends(require_admin)) -> dict:
    """Return current SysReptor config (never exposes the token)."""
    return {
        "url": _sr_url(),
        "token_set": bool(_sr_token()),
    }


@sysreptor_router.put("/config")
async def update_sysreptor_config(
    req: SysReptorConfigRequest,
    _: UserInDB = Depends(require_admin),
) -> dict:
    """Save SysReptor URL and API token to runtime settings."""
    object.__setattr__(settings, _SR_URL_ATTR, req.url.rstrip("/"))
    object.__setattr__(settings, _SR_TOKEN_ATTR, req.api_token)
    return {"ok": True}


# ---------------------------------------------------------------------------
# Endpoints — Remote Projects (proxy)
# ---------------------------------------------------------------------------


@sysreptor_router.get("/projects")
async def list_sr_projects(_: UserInDB = Depends(get_current_user)) -> list[dict]:
    """List all projects on the remote SysReptor instance."""
    if not _sr_configured():
        raise HTTPException(status_code=503, detail="SysReptor not configured")

    async with aiohttp.ClientSession() as session:
        async with session.get(
            f"{_sr_url()}/api/v1/pentestprojects/",
            headers=_sr_headers(),
        ) as resp:
            if resp.status >= 400:
                raise HTTPException(
                    status_code=resp.status,
                    detail=f"SysReptor API error {resp.status}",
                )
            body = await resp.json()

    # body may be paginated: {"results": [...]} or a plain list
    items = body.get("results", body) if isinstance(body, dict) else body
    return [
        {
            "id": p.get("id"),
            "name": p.get("name"),
            "created": p.get("created"),
            "updated": p.get("updated"),
        }
        for p in items
    ]


@sysreptor_router.get("/projects/{project_id}/findings")
async def list_sr_project_findings(
    project_id: str,
    _: UserInDB = Depends(get_current_user),
) -> list[dict]:
    """Fetch raw findings list from a remote SysReptor project."""
    if not _sr_configured():
        raise HTTPException(status_code=503, detail="SysReptor not configured")

    async with aiohttp.ClientSession() as session:
        async with session.get(
            f"{_sr_url()}/api/v1/pentestprojects/{project_id}/findings/",
            headers=_sr_headers(),
        ) as resp:
            if resp.status >= 400:
                raise HTTPException(
                    status_code=resp.status,
                    detail=f"SysReptor API error {resp.status}",
                )
            body = await resp.json()

    return body.get("results", body) if isinstance(body, dict) else body


@sysreptor_router.get("/templates")
async def list_sr_templates(_: UserInDB = Depends(get_current_user)) -> list[dict]:
    """Fetch finding templates from the remote SysReptor instance."""
    if not _sr_configured():
        raise HTTPException(status_code=503, detail="SysReptor not configured")

    async with aiohttp.ClientSession() as session:
        async with session.get(
            f"{_sr_url()}/api/v1/findingtemplates/",
            headers=_sr_headers(),
        ) as resp:
            if resp.status >= 400:
                raise HTTPException(
                    status_code=resp.status,
                    detail=f"SysReptor API error {resp.status}",
                )
            body = await resp.json()

    return body.get("results", body) if isinstance(body, dict) else body


# ---------------------------------------------------------------------------
# Endpoints — Import
# ---------------------------------------------------------------------------


@sysreptor_router.post("/import/json")
async def import_from_json(
    req: ImportJsonRequest,
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    """Convert SysReptor findings JSON to PA format."""
    _check_rate_limit(current_user.id)

    project_id = (req.project or {}).get("id") or ""
    pa_findings = []
    warnings: list[str] = []

    for idx, sr_finding in enumerate(req.findings):
        try:
            pa = sysreptor_finding_to_pa(sr_finding, project_id=project_id)
            pa_findings.append(pa)
        except Exception as exc:
            warnings.append(f"Finding {idx}: conversion failed — {exc}")

    return {
        "findings": pa_findings,
        "count": len(pa_findings),
        "warnings": warnings,
    }


_MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB
_ALLOWED_UPLOAD_MIME = {
    "application/zip",
    "application/json",
    "application/octet-stream",
    "application/x-zip-compressed",
    "application/x-zip",
    "text/plain",
}


@sysreptor_router.post("/import/file")
async def import_from_file(
    file: UploadFile = File(...),
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    """
    Import SysReptor findings from a ZIP or JSON file upload.

    Security:
    - MIME type validated
    - File size limited to 50 MB
    - ZIP path traversal protection
    """
    _check_rate_limit(current_user.id)

    content_type = (file.content_type or "application/octet-stream").lower().split(";")[0].strip()
    if content_type not in _ALLOWED_UPLOAD_MIME:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: {content_type}. Allowed: ZIP or JSON",
        )

    raw = await file.read()
    if len(raw) > _MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File too large (max 50 MB)",
        )

    pa_findings: list[dict] = []
    warnings: list[str] = []
    assets: dict[str, str] = {}

    filename = (file.filename or "").lower()
    is_zip = (
        filename.endswith(".zip")
        or content_type in ("application/zip", "application/x-zip-compressed", "application/x-zip")
        or raw[:2] == b"PK"
    )

    if is_zip:
        project_id = ""
        sr_findings: list[dict] = []

        _ZIP_MAX_TOTAL_BYTES = 200 * 1024 * 1024  # 200 MB decompressed limit (zip bomb guard)
        _ZIP_MAX_ENTRY_BYTES = 50 * 1024 * 1024   # 50 MB per entry
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                # Reject if sum of uncompressed sizes exceeds limit before extracting anything
                total_uncompressed = sum(e.file_size for e in zf.infolist())
                if total_uncompressed > _ZIP_MAX_TOTAL_BYTES:
                    raise HTTPException(
                        status_code=400,
                        detail=f"ZIP decompressed content exceeds {_ZIP_MAX_TOTAL_BYTES // (1024*1024)} MB limit",
                    )

                for entry in zf.infolist():
                    name = entry.filename
                    if entry.file_size > _ZIP_MAX_ENTRY_BYTES:
                        warnings.append(f"Skipped oversized entry: {name}")
                        continue

                    # Path traversal guard
                    try:
                        _assert_safe_zip_entry(name)
                    except ValueError as exc:
                        warnings.append(str(exc))
                        continue

                    if name == "project.json":
                        try:
                            project_data = json.loads(zf.read(name))
                            project_id = project_data.get("id") or ""
                        except Exception as exc:
                            warnings.append(f"Failed to parse project.json: {exc}")

                    elif name.startswith("findings/") and name.endswith(".json"):
                        try:
                            sr_findings.append(json.loads(zf.read(name)))
                        except Exception as exc:
                            warnings.append(f"Failed to parse {name}: {exc}")

                    elif name.startswith("assets/"):
                        try:
                            img_bytes = zf.read(name)
                            ext = _detect_image_mime(img_bytes)
                            if ext is not None:
                                b64 = base64.b64encode(img_bytes).decode()
                                base_name = os.path.basename(name)
                                assets[base_name] = b64
                            else:
                                warnings.append(f"Skipped non-image asset: {name}")
                        except Exception as exc:
                            warnings.append(f"Failed to read asset {name}: {exc}")

        except zipfile.BadZipFile as exc:
            raise HTTPException(status_code=400, detail=f"Invalid ZIP file: {exc}")

        for idx, sr_finding in enumerate(sr_findings):
            try:
                pa_findings.append(sysreptor_finding_to_pa(sr_finding, project_id=project_id))
            except Exception as exc:
                warnings.append(f"Finding {idx}: {exc}")

    else:
        # JSON file
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON: {exc}")

        project_id = ""
        sr_findings_raw: list[dict] = []

        if isinstance(data, list):
            sr_findings_raw = data
        elif isinstance(data, dict):
            # Could be {project: {}, findings: [...]} or a single project export
            if "findings" in data:
                sr_findings_raw = data["findings"]
                project_id = (data.get("project") or {}).get("id") or data.get("id") or ""
            else:
                # Treat as a single finding
                sr_findings_raw = [data]
        else:
            raise HTTPException(status_code=400, detail="Unexpected JSON structure")

        for idx, sr_finding in enumerate(sr_findings_raw):
            try:
                pa_findings.append(sysreptor_finding_to_pa(sr_finding, project_id=project_id))
            except Exception as exc:
                warnings.append(f"Finding {idx}: {exc}")

    result: dict[str, Any] = {
        "findings": pa_findings,
        "count": len(pa_findings),
        "warnings": warnings,
    }
    if assets:
        result["assets"] = assets
    return result


@sysreptor_router.post("/import/pull")
async def import_from_pull(
    req: ImportPullRequest,
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    """Pull findings from a remote SysReptor project and convert to PA format."""
    if not _sr_configured():
        raise HTTPException(status_code=503, detail="SysReptor not configured")

    _check_rate_limit(current_user.id)

    async with aiohttp.ClientSession() as session:
        async with session.get(
            f"{_sr_url()}/api/v1/pentestprojects/{req.project_id}/findings/",
            headers=_sr_headers(),
        ) as resp:
            if resp.status >= 400:
                raise HTTPException(
                    status_code=resp.status,
                    detail=f"SysReptor API error {resp.status}",
                )
            body = await resp.json()

    sr_findings = body.get("results", body) if isinstance(body, dict) else body
    pa_findings = []
    warnings: list[str] = []

    for idx, sr_finding in enumerate(sr_findings):
        try:
            pa_findings.append(sysreptor_finding_to_pa(sr_finding, project_id=req.project_id))
        except Exception as exc:
            warnings.append(f"Finding {idx}: {exc}")

    return {
        "findings": pa_findings,
        "count": len(pa_findings),
        "warnings": warnings,
    }


# ---------------------------------------------------------------------------
# Endpoints — Export
# ---------------------------------------------------------------------------


@sysreptor_router.post("/export/json")
async def export_to_json(
    req: ExportJsonRequest,
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    """Convert PA findings to SysReptor JSON format."""
    _check_rate_limit(current_user.id)

    sr_findings = []
    warnings: list[str] = []

    for idx, pa_finding in enumerate(req.findings):
        try:
            sr_findings.append(pa_finding_to_sysreptor(pa_finding))
        except Exception as exc:
            warnings.append(f"Finding {idx}: {exc}")

    project = {
        "id": str(uuid.uuid4()),
        "name": req.project_name,
        "created": datetime.now(timezone.utc).isoformat(),
        "updated": datetime.now(timezone.utc).isoformat(),
        "pentesters": [],
        "tags": [],
        **(req.metadata or {}),
    }

    return {
        "project": project,
        "findings": sr_findings,
        "count": len(sr_findings),
        "warnings": warnings,
    }


@sysreptor_router.post("/export/zip")
async def export_to_zip(
    req: ExportZipRequest,
    current_user: UserInDB = Depends(get_current_user),
) -> Response:
    """Convert PA findings to a SysReptor-compatible ZIP archive."""
    _check_rate_limit(current_user.id)

    sr_findings = []
    warnings: list[str] = []

    for idx, pa_finding in enumerate(req.findings):
        try:
            sr_findings.append(pa_finding_to_sysreptor(pa_finding))
        except Exception as exc:
            warnings.append(f"Finding {idx}: {exc}")
            sr_findings.append({})

    project = {
        "id": str(uuid.uuid4()),
        "name": req.project_name,
        "created": datetime.now(timezone.utc).isoformat(),
        "updated": datetime.now(timezone.utc).isoformat(),
        "pentesters": [],
        "tags": [],
        **(req.metadata or {}),
    }

    zip_bytes = _build_export_zip(sr_findings, project, req.findings)

    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=report.zip"},
    )


@sysreptor_router.post("/export/push")
async def export_push(
    req: ExportPushRequest,
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    """Push PA findings to a remote SysReptor project (creates project if needed)."""
    if not _sr_configured():
        raise HTTPException(status_code=503, detail="SysReptor not configured")

    _check_rate_limit(current_user.id)

    base_url = _sr_url()
    headers_json = _sr_headers()
    errors: list[str] = []
    pushed_count = 0

    async with aiohttp.ClientSession() as session:
        # Create project if no project_id given
        project_id = req.project_id
        if not project_id:
            proj_payload = {
                "name": req.project_name,
                "pentesters": [],
                "tags": [],
            }
            async with session.post(
                f"{base_url}/api/v1/pentestprojects/",
                json=proj_payload,
                headers=headers_json,
            ) as resp:
                if resp.status >= 400:
                    body = await resp.text()
                    logger.warning("SysReptor create project error %s: %s", resp.status, body[:500])
                    raise HTTPException(
                        status_code=502,
                        detail=f"SysReptor API error {resp.status}",
                    )
                proj_data = await resp.json()
                project_id = proj_data.get("id") or ""

        # Push each finding
        for idx, pa_finding in enumerate(req.findings):
            try:
                sr_finding = pa_finding_to_sysreptor(pa_finding)
            except Exception as exc:
                errors.append(f"Finding {idx}: conversion failed — {exc}")
                continue

            async with session.post(
                f"{base_url}/api/v1/pentestprojects/{project_id}/findings/",
                json=sr_finding,
                headers=headers_json,
            ) as resp:
                if resp.status >= 400:
                    body = await resp.text()
                    errors.append(f"Finding {idx}: push failed ({resp.status}) — {body}")
                    continue

            pushed_count += 1

            # Upload images
            for img_idx, img_data_url in enumerate(pa_finding.get("pocImages") or []):
                try:
                    if "," in img_data_url:
                        b64_part = img_data_url.split(",", 1)[1]
                    else:
                        b64_part = img_data_url
                    img_bytes = base64.b64decode(b64_part)
                    ext = _detect_image_mime(img_bytes)
                    if ext is None:
                        errors.append(
                            f"Finding {idx} image {img_idx}: invalid image format, skipped"
                        )
                        continue

                    form = aiohttp.FormData()
                    form.add_field(
                        "image",
                        img_bytes,
                        filename=f"poc_{img_idx}.{ext}",
                        content_type=f"image/{ext}",
                    )
                    # Strip Content-Type from headers (FormData sets its own)
                    img_headers = {
                        k: v for k, v in headers_json.items() if k.lower() != "content-type"
                    }
                    async with session.post(
                        f"{base_url}/api/v1/pentestprojects/{project_id}/images/",
                        data=form,
                        headers=img_headers,
                    ) as img_resp:
                        if img_resp.status >= 400:
                            body = await img_resp.text()
                            errors.append(
                                f"Finding {idx} image {img_idx}: upload failed ({img_resp.status})"
                            )
                except Exception as exc:
                    errors.append(f"Finding {idx} image {img_idx}: {exc}")

    return {
        "project_id": project_id,
        "pushed_count": pushed_count,
        "errors": errors,
    }


# ---------------------------------------------------------------------------
# Endpoints — Sync
# ---------------------------------------------------------------------------


def _normalize_title(title: str) -> str:
    """Normalize title for fuzzy matching (lowercase, strip non-alphanumeric)."""
    return re.sub(r"[^a-z0-9 ]", "", title.lower()).strip()


@sysreptor_router.post("/sync")
async def sync_findings(
    req: SyncRequest,
    current_user: UserInDB = Depends(get_current_user),
) -> dict:
    """
    Synchronise local PA findings with a remote SysReptor project.

    Modes:
    - pull: fetch remote, convert to PA, return with NEW_REMOTE markers
    - push: convert local, push all to remote (overwrite)
    - merge: smart diff using sysreptor_id and title similarity
    """
    if not _sr_configured():
        raise HTTPException(status_code=503, detail="SysReptor not configured")

    if req.mode not in ("pull", "push", "merge"):
        raise HTTPException(status_code=400, detail="mode must be 'pull', 'push', or 'merge'")

    base_url = _sr_url()
    headers_json = _sr_headers()

    # ---------------------------------------------------------------------------
    # Pull mode: fetch remote, return all as NEW_REMOTE
    # ---------------------------------------------------------------------------
    if req.mode == "pull":
        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{base_url}/api/v1/pentestprojects/{req.project_id}/findings/",
                headers=headers_json,
            ) as resp:
                if resp.status >= 400:
                    raise HTTPException(
                        status_code=resp.status,
                        detail=f"SysReptor API error {resp.status}",
                    )
                body = await resp.json()

        sr_findings = body.get("results", body) if isinstance(body, dict) else body
        remote_pa = []
        for sr in sr_findings:
            pa = sysreptor_finding_to_pa(sr, project_id=req.project_id)
            pa["_sync_status"] = "NEW_REMOTE"
            remote_pa.append(pa)

        return {
            "mode": "pull",
            "to_add": remote_pa,
            "to_update": [],
            "conflicts": [],
            "unchanged_count": 0,
        }

    # ---------------------------------------------------------------------------
    # Push mode: convert local and push all to remote
    # ---------------------------------------------------------------------------
    if req.mode == "push":
        errors: list[str] = []
        pushed = 0

        async with aiohttp.ClientSession() as session:
            for idx, pa_finding in enumerate(req.local_findings):
                try:
                    sr_finding = pa_finding_to_sysreptor(pa_finding)
                except Exception as exc:
                    errors.append(f"Finding {idx}: conversion failed — {exc}")
                    continue

                async with session.post(
                    f"{base_url}/api/v1/pentestprojects/{req.project_id}/findings/",
                    json=sr_finding,
                    headers=headers_json,
                ) as resp:
                    if resp.status >= 400:
                        body = await resp.text()
                        errors.append(f"Finding {idx}: push failed ({resp.status})")
                    else:
                        pushed += 1

        return {
            "mode": "push",
            "pushed_count": pushed,
            "errors": errors,
        }

    # ---------------------------------------------------------------------------
    # Merge mode
    # ---------------------------------------------------------------------------
    async with aiohttp.ClientSession() as session:
        async with session.get(
            f"{base_url}/api/v1/pentestprojects/{req.project_id}/findings/",
            headers=headers_json,
        ) as resp:
            if resp.status >= 400:
                raise HTTPException(
                    status_code=resp.status,
                    detail=f"SysReptor API error {resp.status}",
                )
            body = await resp.json()

    sr_findings = body.get("results", body) if isinstance(body, dict) else body

    # Convert remote to PA format
    remote_by_sr_id: dict[str, dict] = {}
    remote_by_title: dict[str, dict] = {}
    for sr in sr_findings:
        pa = sysreptor_finding_to_pa(sr, project_id=req.project_id)
        sr_id = sr.get("id") or ""
        if sr_id:
            remote_by_sr_id[sr_id] = pa
        norm_title = _normalize_title(pa.get("title") or "")
        if norm_title:
            remote_by_title[norm_title] = pa

    to_add: list[dict] = []
    to_update: list[dict] = []
    conflicts: list[dict] = []
    unchanged_count = 0
    matched_remote_ids: set[str] = set()

    for local in req.local_findings:
        local_sr_id = local.get("sysreptor_id") or ""
        local_title_norm = _normalize_title(local.get("title") or "")

        # Try to match by sysreptor_id first, then by title
        remote_match = None
        if local_sr_id and local_sr_id in remote_by_sr_id:
            remote_match = remote_by_sr_id[local_sr_id]
            matched_remote_ids.add(local_sr_id)
        elif local_title_norm and local_title_norm in remote_by_title:
            remote_match = remote_by_title[local_title_norm]
            sr_id = remote_match.get("sysreptor_id") or ""
            if sr_id:
                matched_remote_ids.add(sr_id)

        if remote_match is None:
            # Local only — new local finding
            merged = dict(local)
            merged["_sync_status"] = "NEW_LOCAL"
            to_add.append(merged)
            continue

        # Compare updatedAt to detect conflicts
        local_updated = local.get("updatedAt") or ""
        remote_updated = remote_match.get("updatedAt") or ""

        if local_updated and remote_updated and local_updated != remote_updated:
            # Both sides have been updated since last sync
            conflicts.append({"local": local, "remote": remote_match})
        elif local_updated == remote_updated or not (local_updated and remote_updated):
            unchanged_count += 1
        else:
            # Only one side changed — take the remote update
            merged = dict(remote_match)
            merged["_sync_status"] = "UPDATED_REMOTE"
            to_update.append(merged)

    # New remote findings (not matched to any local)
    for sr_id, remote_pa in remote_by_sr_id.items():
        if sr_id not in matched_remote_ids:
            merged = dict(remote_pa)
            merged["_sync_status"] = "NEW_REMOTE"
            to_add.append(merged)

    # Also check by title for unmatched remote (for findings without an ID)
    for title_norm, remote_pa in remote_by_title.items():
        sr_id = remote_pa.get("sysreptor_id") or ""
        if sr_id and sr_id not in matched_remote_ids:
            # Already handled above via sr_id loop
            pass
        elif not sr_id:
            # Title-only match: check if any local was matched via title
            already_counted = any(
                _normalize_title(f.get("title") or "") == title_norm
                for f in req.local_findings
            )
            if not already_counted:
                merged = dict(remote_pa)
                merged["_sync_status"] = "NEW_REMOTE"
                to_add.append(merged)

    return {
        "mode": "merge",
        "to_add": to_add,
        "to_update": to_update,
        "conflicts": conflicts,
        "unchanged_count": unchanged_count,
    }
