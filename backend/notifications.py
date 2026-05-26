"""
Webhook notifications for PentestArsenal — Discord, Telegram, Email SMTP & generic webhook.
Called at pipeline completion and on critical findings.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import smtplib
import ssl as _ssl
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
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
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: Optional[int] = None
    SMTP_USER: Optional[str] = None
    SMTP_PASS: Optional[str] = None
    SMTP_FROM: Optional[str] = None
    SMTP_TO: Optional[str] = None
    SMTP_TLS: Optional[bool] = None
    WEBHOOK_URL: Optional[str] = None
    WEBHOOK_SECRET: Optional[str] = None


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
        "SMTP_HOST":            settings.SMTP_HOST,
        "SMTP_PORT":            settings.SMTP_PORT,
        "SMTP_USER":            settings.SMTP_USER,
        "SMTP_PASS":            "•" * len(settings.SMTP_PASS) if settings.SMTP_PASS else "",
        "SMTP_FROM":            settings.SMTP_FROM,
        "SMTP_TO":              settings.SMTP_TO,
        "SMTP_TLS":             settings.SMTP_TLS,
        "WEBHOOK_URL":          settings.WEBHOOK_URL,
        "WEBHOOK_SECRET":       "•" * len(settings.WEBHOOK_SECRET) if settings.WEBHOOK_SECRET else "",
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
    if req.SMTP_HOST is not None:
        object.__setattr__(settings, "SMTP_HOST", req.SMTP_HOST)
    if req.SMTP_PORT is not None:
        object.__setattr__(settings, "SMTP_PORT", req.SMTP_PORT)
    if req.SMTP_USER is not None:
        object.__setattr__(settings, "SMTP_USER", req.SMTP_USER)
    if req.SMTP_PASS is not None and "•" not in req.SMTP_PASS:
        object.__setattr__(settings, "SMTP_PASS", req.SMTP_PASS)
    if req.SMTP_FROM is not None:
        object.__setattr__(settings, "SMTP_FROM", req.SMTP_FROM)
    if req.SMTP_TO is not None:
        object.__setattr__(settings, "SMTP_TO", req.SMTP_TO)
    if req.SMTP_TLS is not None:
        object.__setattr__(settings, "SMTP_TLS", req.SMTP_TLS)
    if req.WEBHOOK_URL is not None:
        object.__setattr__(settings, "WEBHOOK_URL", req.WEBHOOK_URL)
    if req.WEBHOOK_SECRET is not None and "•" not in req.WEBHOOK_SECRET:
        object.__setattr__(settings, "WEBHOOK_SECRET", req.WEBHOOK_SECRET)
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

    if settings.SMTP_HOST and settings.SMTP_TO:
        ok, err = await send_email("PentestArsenal — Teste de notificação", msg)
        results["email"] = "ok" if ok else f"erro: {err}"
    else:
        results["email"] = "não configurado"

    if settings.WEBHOOK_URL:
        ok, err = await send_webhook({"event": "test", "message": msg})
        results["webhook"] = "ok" if ok else f"erro: {err}"
    else:
        results["webhook"] = "não configurado"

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


async def send_email(subject: str, body: str) -> tuple[bool, str]:
    host = settings.SMTP_HOST
    port = settings.SMTP_PORT
    user = settings.SMTP_USER
    password = settings.SMTP_PASS
    from_addr = settings.SMTP_FROM or user
    to_addr = settings.SMTP_TO
    use_tls = settings.SMTP_TLS

    if not host or not to_addr:
        return False, "SMTP_HOST or SMTP_TO not configured"

    def _send() -> None:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = from_addr
        msg["To"] = to_addr
        msg.attach(MIMEText(body, "plain", "utf-8"))

        if use_tls and port == 465:
            ctx = _ssl.create_default_context()
            with smtplib.SMTP_SSL(host, port, context=ctx, timeout=15) as server:
                if user and password:
                    server.login(user, password)
                server.sendmail(from_addr, [to_addr], msg.as_string())
        else:
            with smtplib.SMTP(host, port, timeout=15) as server:
                if use_tls:
                    server.starttls(context=_ssl.create_default_context())
                if user and password:
                    server.login(user, password)
                server.sendmail(from_addr, [to_addr], msg.as_string())

    try:
        await asyncio.get_event_loop().run_in_executor(None, _send)
        return True, ""
    except Exception as exc:
        logger.warning("Email notification failed: %s", exc)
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


async def send_webhook(payload: dict) -> tuple[bool, str]:
    url = settings.WEBHOOK_URL
    if not url:
        return False, "WEBHOOK_URL not configured"
    body = json.dumps(payload, separators=(",", ":")).encode()
    headers: dict[str, str] = {"Content-Type": "application/json"}
    if settings.WEBHOOK_SECRET:
        sig = hmac.new(settings.WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()
        headers["X-PentestArsenal-Signature"] = f"sha256={sig}"
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                url, data=body, headers=headers, timeout=aiohttp.ClientTimeout(total=10)
            ) as resp:
                if resp.status < 300:
                    return True, ""
                text = await resp.text()
                return False, f"HTTP {resp.status}: {text[:200]}"
    except Exception as exc:
        logger.warning("Webhook notification failed: %s", exc)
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

    if settings.SMTP_HOST and settings.SMTP_TO:
        email_body = (
            f"Pipeline {status} — {target}\n\n"
            f"Job ID: {job_id[:8]}\n"
            f"Subdomínios: {subs}\n"
            f"Critical: {nuclei_c}  High: {nuclei_h}  Medium: {nuclei_m}  Low: {nuclei_l}\n"
        )
        await send_email(f"[PentestArsenal] Pipeline {status} — {target}", email_body)

    if settings.WEBHOOK_URL:
        await send_webhook({
            "event": "pipeline_complete",
            "target": target,
            "job_id": job_id,
            "status": status,
            "subdomains": subs,
            "critical": nuclei_c,
            "high": nuclei_h,
            "medium": nuclei_m,
            "low": nuclei_l,
        })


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

    if settings.WEBHOOK_URL:
        await send_webhook({
            "event": "critical_finding",
            "target": target,
            "finding_title": finding_title,
            "severity": severity,
            "url": url,
        })
