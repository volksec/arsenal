"""
Immutable append-only audit log for PentestArsenal.
Each entry is SHA-256 chained to the previous one to detect tampering.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query

from auth import UserInDB, get_current_user, require_admin
from config import settings

logger = logging.getLogger(__name__)

audit_router = APIRouter(prefix="/api/audit", tags=["audit"])

_AUDIT_FILE_NAME = "audit_log.jsonl"


def _audit_path() -> str:
    return os.path.join(settings.DATA_DIR, _AUDIT_FILE_NAME)


def _hash_entry(prev_hash: str, entry: dict) -> str:
    raw = prev_hash + json.dumps(entry, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def log_action(
    action: str,
    actor: str,
    target: str = "",
    details: Optional[dict] = None,
    ip: str = "",
) -> None:
    """Append an immutable audit entry. Non-blocking: errors are logged but not raised."""
    try:
        path = _audit_path()
        os.makedirs(os.path.dirname(path), exist_ok=True)

        # Read last hash
        prev_hash = "0" * 64
        if os.path.exists(path):
            with open(path, "rb") as f:
                # Seek to last non-empty line efficiently
                try:
                    f.seek(-2, 2)
                    while f.read(1) != b"\n":
                        f.seek(-2, 1)
                    last_line = f.readline().decode("utf-8", errors="replace").strip()
                    if last_line:
                        last_entry = json.loads(last_line)
                        prev_hash = last_entry.get("hash", prev_hash)
                except OSError:
                    pass

        entry: dict = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "action": action,
            "actor": actor,
            "target": target,
            "ip": ip,
            "details": details or {},
        }
        entry["hash"] = _hash_entry(prev_hash, entry)

        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, separators=(",", ":")) + "\n")
    except Exception as exc:
        logger.warning("Failed to write audit log: %s", exc)


def read_audit_log(limit: int = 200, offset: int = 0) -> list[dict]:
    path = _audit_path()
    if not os.path.exists(path):
        return []
    entries: list[dict] = []
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        for line in f:
            line = line.strip()
            if line:
                try:
                    entries.append(json.loads(line))
                except json.JSONDecodeError:
                    pass
    # Most recent first
    entries.reverse()
    return entries[offset: offset + limit]


def verify_chain() -> dict:
    """Verify the hash chain integrity. Returns {ok, total, tampered_at}."""
    path = _audit_path()
    if not os.path.exists(path):
        return {"ok": True, "total": 0, "tampered_at": None}

    prev_hash = "0" * 64
    total = 0
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            total += 1
            stored_hash = entry.pop("hash", None)
            expected = _hash_entry(prev_hash, entry)
            if stored_hash != expected:
                return {"ok": False, "total": total, "tampered_at": total}
            entry["hash"] = stored_hash
            prev_hash = stored_hash

    return {"ok": True, "total": total, "tampered_at": None}


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@audit_router.get("/")
async def get_audit_log(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    action: str = Query("", alias="action"),
    actor: str = Query("", alias="actor"),
    _: UserInDB = Depends(require_admin),
) -> dict:
    entries = read_audit_log(limit=500, offset=0)
    if action:
        entries = [e for e in entries if action.lower() in e.get("action", "").lower()]
    if actor:
        entries = [e for e in entries if actor.lower() in e.get("actor", "").lower()]
    total = len(entries)
    return {
        "entries": entries[offset: offset + limit],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@audit_router.get("/verify")
async def verify_audit_chain(_: UserInDB = Depends(require_admin)) -> dict:
    return verify_chain()


@audit_router.get("/export")
async def export_audit_log(
    fmt: str = Query("json", alias="format"),
    _: UserInDB = Depends(require_admin),
):
    """Export the full audit log as JSON or CSV (chronological order)."""
    import csv
    import io
    from fastapi.responses import Response

    entries = list(reversed(read_audit_log(limit=10_000, offset=0)))

    if fmt == "csv":
        out = io.StringIO()
        fields = ["ts", "action", "actor", "target", "ip", "hash"]
        writer = csv.DictWriter(out, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(entries)
        return Response(
            content=out.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="audit_log.csv"'},
        )

    content = json.dumps(
        {"exported_at": datetime.now(timezone.utc).isoformat(), "total": len(entries), "entries": entries},
        indent=2,
    )
    return Response(
        content=content,
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="audit_log.json"'},
    )
