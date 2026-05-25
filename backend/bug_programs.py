"""
Bug bounty program proxy for PentestArsenal — HackerOne & Bugcrowd.
Exports: programs_router  (prefix="/api/programs")
"""
from __future__ import annotations

import logging

import aiohttp
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional

from auth import UserInDB, get_current_user, require_admin
from config import settings

logger = logging.getLogger(__name__)

programs_router = APIRouter(prefix="/api/programs", tags=["programs"])


# ---------------------------------------------------------------------------
# Config model
# ---------------------------------------------------------------------------


class ProgramsConfigRequest(BaseModel):
    HACKERONE_USERNAME: Optional[str] = None
    HACKERONE_API_TOKEN: Optional[str] = None
    BUGCROWD_EMAIL: Optional[str] = None
    BUGCROWD_API_TOKEN: Optional[str] = None


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _h1_configured() -> bool:
    return bool(
        getattr(settings, "HACKERONE_USERNAME", "")
        and getattr(settings, "HACKERONE_API_TOKEN", "")
    )


def _bugcrowd_configured() -> bool:
    return bool(getattr(settings, "BUGCROWD_API_TOKEN", ""))


# ---------------------------------------------------------------------------
# GET /hackerone
# ---------------------------------------------------------------------------


@programs_router.get("/hackerone")
async def hackerone_programs(
    _: UserInDB = Depends(get_current_user),
) -> list[dict]:
    if not _h1_configured():
        raise HTTPException(
            status_code=503,
            detail="Credenciais HackerOne não configuradas. Configure HACKERONE_USERNAME e HACKERONE_API_TOKEN.",
        )

    username = getattr(settings, "HACKERONE_USERNAME", "")
    token = getattr(settings, "HACKERONE_API_TOKEN", "")

    async with aiohttp.ClientSession() as session:
        async with session.get(
            "https://api.hackerone.com/v1/hackers/programs",
            params={"page[size]": 50},
            auth=aiohttp.BasicAuth(username, token),
            headers={"Accept": "application/json"},
        ) as resp:
            if resp.status == 401:
                raise HTTPException(status_code=401, detail="Credenciais HackerOne inválidas")
            if resp.status != 200:
                raise HTTPException(
                    status_code=resp.status,
                    detail=f"HackerOne API error {resp.status}",
                )
            body = await resp.json()

    programs = []
    for item in body.get("data", []):
        attrs = item.get("attributes", {})
        bounties = attrs.get("structured_policy", {})

        # Extract min/max bounty from submission_state attributes
        min_bounty = attrs.get("min_bounty_table_value")
        max_bounty = attrs.get("max_bounty_table_value")

        programs.append(
            {
                "handle": attrs.get("handle", ""),
                "name": attrs.get("name", attrs.get("handle", "")),
                "policy_url": f"https://hackerone.com/{attrs.get('handle', '')}",
                "submission_state": attrs.get("submission_state", ""),
                "offers_bounties": attrs.get("offers_bounties", False),
                "min_bounty": min_bounty,
                "max_bounty": max_bounty,
            }
        )

    return programs


# ---------------------------------------------------------------------------
# GET /bugcrowd
# ---------------------------------------------------------------------------


@programs_router.get("/bugcrowd")
async def bugcrowd_programs(
    _: UserInDB = Depends(get_current_user),
) -> list[dict]:
    if not _bugcrowd_configured():
        raise HTTPException(
            status_code=503,
            detail="Token Bugcrowd não configurado. Configure BUGCROWD_API_TOKEN.",
        )

    token = getattr(settings, "BUGCROWD_API_TOKEN", "")

    async with aiohttp.ClientSession() as session:
        async with session.get(
            "https://api.bugcrowd.com/programs",
            params={"page[limit]": 50},
            headers={
                "Authorization": f"Token {token}",
                "Accept": "application/vnd.bugcrowd.v4+json",
            },
        ) as resp:
            if resp.status == 401:
                raise HTTPException(status_code=401, detail="Token Bugcrowd inválido")
            if resp.status != 200:
                raise HTTPException(
                    status_code=resp.status,
                    detail=f"Bugcrowd API error {resp.status}",
                )
            body = await resp.json()

    programs = []
    for item in body.get("data", []):
        attrs = item.get("attributes", {})
        programs.append(
            {
                "name": attrs.get("name", ""),
                "code": attrs.get("code", item.get("id", "")),
                "program_url": attrs.get("program_url", f"https://bugcrowd.com/{attrs.get('code', '')}"),
                "started_accepting_at": attrs.get("started_accepting_at"),
                "reward_range": attrs.get("reward_range", attrs.get("min_payout")),
            }
        )

    return programs


# ---------------------------------------------------------------------------
# GET /status
# ---------------------------------------------------------------------------


@programs_router.get("/status")
async def programs_status(
    _: UserInDB = Depends(get_current_user),
) -> dict:
    return {
        "hackerone": _h1_configured(),
        "bugcrowd": _bugcrowd_configured(),
    }


# ---------------------------------------------------------------------------
# PUT /config  — persist bug program API keys at runtime
# ---------------------------------------------------------------------------

_PROGRAM_KEYS = [
    "HACKERONE_USERNAME",
    "HACKERONE_API_TOKEN",
    "BUGCROWD_EMAIL",
    "BUGCROWD_API_TOKEN",
]


@programs_router.put("/config")
async def update_programs_config(
    req: ProgramsConfigRequest,
    _: UserInDB = Depends(require_admin),
) -> dict:
    """Store bug program keys in settings at runtime (in-memory; restart to persist via .env)."""
    for key in _PROGRAM_KEYS:
        value = getattr(req, key, None)
        if value is not None:
            object.__setattr__(settings, key, value)
    return {"ok": True}


@programs_router.get("/config")
async def get_programs_config(
    _: UserInDB = Depends(require_admin),
) -> dict:
    """Return current program config (masks secrets)."""
    def mask(v: str) -> str:
        if not v:
            return ""
        if len(v) <= 8:
            return "••••••••"
        return v[:4] + "••••••••" + v[-2:]

    return {
        "HACKERONE_USERNAME":  getattr(settings, "HACKERONE_USERNAME", ""),
        "HACKERONE_API_TOKEN": mask(getattr(settings, "HACKERONE_API_TOKEN", "")),
        "BUGCROWD_EMAIL":      getattr(settings, "BUGCROWD_EMAIL", ""),
        "BUGCROWD_API_TOKEN":  mask(getattr(settings, "BUGCROWD_API_TOKEN", "")),
    }
