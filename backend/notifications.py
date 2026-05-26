"""
Webhook notifications for PentestArsenal — Discord & Telegram.
Called at pipeline completion and on critical findings.
"""
from __future__ import annotations

import logging
from typing import Any, Optional

import aiohttp
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from auth import UserInDB, require_admin
from config import settings

logger = logging.getLogger(__name__)

notifications_router = APIRouter(prefix="/api/notifications", tags=["notifications"])

# ---------------------------------------------------------------------------
# Config models
# ---------------------------------------------------------------------------

class NotificationsConfigRequest(BaseModel):
    DISCORD_WEBHOOK_URL: Optional[str] = None
    TELEGRAM_BOT_TOKEN: Optional[str] = None
    TELEGRAM_CHAT_ID: Optional[str] = None
    NOTIFY_ON_COMPLETE: Optional[bool] = None
    NOTIFY_ON_CRITICAL: Optional[bool] = None


# ---------------------------------------------------------------------------
# GET /config
# ---------------------------------------------------------------------------

@notifications_router.get("/config")
async def get_notifications_config(_: UserInDB = Depends(require_admin)) -> dict:
    return {
        "DISCORD_WEBHOOK_URL":  settings.DISCORD_WEBHOOK_URL,
        "TELEGRAM_BOT_TOKEN":   settings.TELEGRAM_BOT_TOKEN,
        "TELEGRAM_CHAT_ID":     settings.TELEGRAM_CHAT_ID,
        "NOTIFY_ON_COMPLETE":   settings.NOTIFY_ON_COMPLETE,
        "NOTIFY_ON_CRITICAL":   settings.NOTIFY_ON_CRITICAL,
    }


@notifications_router.put("/config")
async def update_notifications_config(
    req: NotificationsConfigRequest, _: UserInDB = Depends(require_admin)
) -> dict:
    if req.DISCORD_WEBHOOK_URL is not None:
        object.__setattr__(settings, "DISCORD_WEBHOOK_URL", req.DISCORD_WEBHOOK_URL)
    if req.TELEGRAM_BOT_TOKEN is not None:
        object.__setattr__(settings, "TELEGRAM_BOT_TOKEN", req.TELEGRAM_BOT_TOKEN)
    if req.TELEGRAM_CHAT_ID is not None:
        object.__setattr__(settings, "TELEGRAM_CHAT_ID", req.TELEGRAM_CHAT_ID)
    if req.NOTIFY_ON_COMPLETE is not None:
        object.__setattr__(settings, "NOTIFY_ON_COMPLETE", req.NOTIFY_ON_COMPLETE)
    if req.NOTIFY_ON_CRITICAL is not None:
        object.__setattr__(settings, "NOTIFY_ON_CRITICAL", req.NOTIFY_ON_CRITICAL)
    return await get_notifications_config(_)


# ---------------------------------------------------------------------------
# POST /test  — send a test message to all configured channels
# ---------------------------------------------------------------------------

@notifications_router.post("/test")
async def test_notifications(_: UserInDB = Depends(require_admin)) -> dict:
    results: dict[str, Any] = {}
    msg = "PentestArsenal — notificações configuradas com sucesso!"

    if settings.DISCORD_WEBHOOK_URL:
        ok, err = await send_discord(msg)
        results["discord"] = "ok" if ok else f"erro: {err}"
    else:
        results["discord"] = "não configurado"

    if settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHAT_ID:
        ok, err = await send_telegram(msg)
        results["telegram"] = "ok" if ok else f"erro: {err}"
    else:
        results["telegram"] = "não configurado"

    return results


# ---------------------------------------------------------------------------
# Core send functions
# ---------------------------------------------------------------------------

async def send_discord(message: str, embeds: Optional[list[dict]] = None) -> tuple[bool, str]:
    url = settings.DISCORD_WEBHOOK_URL
    if not url:
        return False, "DISCORD_WEBHOOK_URL not configured"
    payload: dict[str, Any] = {}
    if embeds:
        payload["embeds"] = embeds
    else:
        payload["content"] = message
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(url, json=payload, timeout=aiohttp.ClientTimeout(total=10)) as resp:
                if resp.status in (200, 204):
                    return True, ""
                text = await resp.text()
                return False, f"HTTP {resp.status}: {text[:200]}"
    except Exception as exc:
        logger.warning("Discord notification failed: %s", exc)
        return False, str(exc)


async def send_telegram(message: str) -> tuple[bool, str]:
    token = settings.TELEGRAM_BOT_TOKEN
    chat_id = settings.TELEGRAM_CHAT_ID
    if not token or not chat_id:
        return False, "TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not configured"
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = {"chat_id": chat_id, "text": message, "parse_mode": "HTML"}
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(url, json=payload, timeout=aiohttp.ClientTimeout(total=10)) as resp:
                data = await resp.json()
                if data.get("ok"):
                    return True, ""
                return False, data.get("description", f"HTTP {resp.status}")
    except Exception as exc:
        logger.warning("Telegram notification failed: %s", exc)
        return False, str(exc)


# ---------------------------------------------------------------------------
# High-level helpers called from pipeline
# ---------------------------------------------------------------------------

SEVERITY_EMOJI = {
    "critical": "🔴",
    "high":     "🟠",
    "medium":   "🟡",
    "low":      "🔵",
    "info":     "⚪",
}

DISCORD_COLORS = {
    "critical": 0xE53E3E,
    "high":     0xED8936,
    "medium":   0xECC94B,
    "low":      0x4299E1,
    "info":     0x718096,
}


async def notify_pipeline_complete(
    target: str,
    job_id: str,
    status: str,
    results: dict,
    critical_count: int = 0,
    high_count: int = 0,
) -> None:
    """Called at end of pipeline to fire Discord + Telegram notifications."""
    if not getattr(settings, "NOTIFY_ON_COMPLETE", True):
        return

    subs     = results.get("subdomains", 0)
    nuclei_c = results.get("critical", 0) + critical_count
    nuclei_h = results.get("high", 0) + high_count
    nuclei_m = results.get("medium", 0)
    nuclei_l = results.get("low", 0)

    status_emoji = "✅" if status == "completed" else "⚠️"

    # Plain text (Telegram)
    lines = [
        f"{status_emoji} <b>PentestArsenal — Pipeline {status}</b>",
        f"🎯 Alvo: <code>{target}</code>",
        f"🆔 Job: <code>{job_id[:8]}</code>",
        f"🌐 Subdomínios: <b>{subs}</b>",
        "🔍 Nuclei:",
        f"  🔴 Critical: {nuclei_c}  🟠 High: {nuclei_h}  🟡 Medium: {nuclei_m}  🔵 Low: {nuclei_l}",
    ]
    plain_text = "\n".join(lines)

    # Discord embed
    color = DISCORD_COLORS["critical"] if nuclei_c > 0 else (
        DISCORD_COLORS["high"] if nuclei_h > 0 else DISCORD_COLORS["info"]
    )
    embeds = [{
        "title": f"{status_emoji} Pipeline {status} — {target}",
        "color": color,
        "fields": [
            {"name": "Alvo",        "value": f"`{target}`",    "inline": True},
            {"name": "Job ID",      "value": f"`{job_id[:8]}`","inline": True},
            {"name": "Subdomínios", "value": str(subs),        "inline": True},
            {"name": "Critical",    "value": str(nuclei_c),    "inline": True},
            {"name": "High",        "value": str(nuclei_h),    "inline": True},
            {"name": "Medium",      "value": str(nuclei_m),    "inline": True},
        ],
        "footer": {"text": "PentestArsenal"},
    }]

    if settings.DISCORD_WEBHOOK_URL:
        await send_discord("", embeds=embeds)

    if settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHAT_ID:
        await send_telegram(plain_text)


async def notify_critical_finding(
    target: str,
    finding_title: str,
    severity: str,
    url: str = "",
) -> None:
    """Fire an immediate alert when a critical/high nuclei finding is detected."""
    if not getattr(settings, "NOTIFY_ON_CRITICAL", True):
        return

    emoji = SEVERITY_EMOJI.get(severity, "⚪")
    plain = (
        f"{emoji} <b>Finding {severity.upper()}</b>\n"
        f"🎯 Alvo: <code>{target}</code>\n"
        f"📋 {finding_title}"
        + (f"\n🔗 {url}" if url else "")
    )

    color = DISCORD_COLORS.get(severity, DISCORD_COLORS["info"])
    embeds = [{
        "title": f"{emoji} {severity.upper()} — {finding_title}",
        "color": color,
        "fields": [
            {"name": "Alvo",      "value": f"`{target}`", "inline": True},
            {"name": "Severidade","value": severity,      "inline": True},
        ] + ([{"name": "URL", "value": url, "inline": False}] if url else []),
        "footer": {"text": "PentestArsenal"},
    }]

    if settings.DISCORD_WEBHOOK_URL:
        await send_discord("", embeds=embeds)

    if settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHAT_ID:
        await send_telegram(plain)
