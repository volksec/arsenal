"""
Integration router for PentestArsenal — Notion, Jira, Slack exports.
Exports: integrations_router  (prefix="/api/integrations")
"""
from __future__ import annotations

import base64
import logging
from datetime import date
from typing import Optional

import aiohttp
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import UserInDB, get_current_user, require_admin
from config import settings

logger = logging.getLogger(__name__)

integrations_router = APIRouter(prefix="/api/integrations", tags=["integrations"])

# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------


class IntegrationsConfigRequest(BaseModel):
    NOTION_API_KEY: Optional[str] = None
    NOTION_DATABASE_ID: Optional[str] = None
    JIRA_URL: Optional[str] = None
    JIRA_EMAIL: Optional[str] = None
    JIRA_API_TOKEN: Optional[str] = None
    JIRA_PROJECT_KEY: Optional[str] = None
    SLACK_WEBHOOK_URL: Optional[str] = None
    GITHUB_TOKEN: Optional[str] = None
    GITHUB_REPO: Optional[str] = None


class NotionExportRequest(BaseModel):
    title: str
    content: str
    severity: Optional[str] = None
    target: Optional[str] = None


class JiraExportRequest(BaseModel):
    title: str
    content: str
    severity: Optional[str] = None
    issuetype: str = "Bug"


class SlackExportRequest(BaseModel):
    title: str
    content: str
    severity: Optional[str] = None
    target: Optional[str] = None


class GithubIssueRequest(BaseModel):
    title: str
    body: str
    severity: Optional[str] = "medium"
    labels: Optional[list[str]] = None


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_SEVERITY_TO_JIRA_PRIORITY = {
    "CRITICAL": "Highest",
    "HIGH": "High",
    "MEDIUM": "Medium",
    "LOW": "Low",
}

_SEVERITY_TO_SLACK_COLOR = {
    "CRITICAL": "danger",
    "HIGH": "warning",
    "MEDIUM": "#f59e0b",
    "LOW": "good",
}


def _notion_key() -> str:
    return getattr(settings, "NOTION_API_KEY", "")


def _notion_db() -> str:
    return getattr(settings, "NOTION_DATABASE_ID", "")


def _jira_configured() -> bool:
    return all([
        getattr(settings, "JIRA_URL", ""),
        getattr(settings, "JIRA_EMAIL", ""),
        getattr(settings, "JIRA_API_TOKEN", ""),
        getattr(settings, "JIRA_PROJECT_KEY", ""),
    ])


def _slack_webhook() -> str:
    return getattr(settings, "SLACK_WEBHOOK_URL", "")


# ---------------------------------------------------------------------------
# POST /notion/export
# ---------------------------------------------------------------------------


@integrations_router.post("/notion/export")
async def notion_export(
    req: NotionExportRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    api_key = _notion_key()
    database_id = _notion_db()

    if not api_key:
        raise HTTPException(status_code=503, detail="NOTION_API_KEY não configurada")

    properties: dict = {
        "Name": {
            "title": [{"text": {"content": req.title}}]
        },
        "Created": {
            "date": {"start": date.today().isoformat()}
        },
    }

    if req.severity:
        properties["Severity"] = {"select": {"name": req.severity.upper()}}

    if req.target:
        properties["Target"] = {
            "rich_text": [{"text": {"content": req.target}}]
        }

    content_text = req.content[:2000] if req.content else ""

    payload = {
        "parent": {"database_id": database_id},
        "properties": properties,
        "children": [
            {
                "object": "block",
                "type": "paragraph",
                "paragraph": {
                    "rich_text": [{"type": "text", "text": {"content": content_text}}]
                },
            }
        ],
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json",
    }

    async with aiohttp.ClientSession() as session:
        async with session.post(
            "https://api.notion.com/v1/pages",
            json=payload,
            headers=headers,
        ) as resp:
            body = await resp.json()
            if resp.status not in (200, 201):
                logger.warning("Notion API error %s: %s", resp.status, body)
                raise HTTPException(status_code=502, detail=f"Notion API error {resp.status}")
            return {"url": body.get("url", ""), "id": body.get("id", "")}


# ---------------------------------------------------------------------------
# POST /jira/export
# ---------------------------------------------------------------------------


@integrations_router.post("/jira/export")
async def jira_export(
    req: JiraExportRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    if not _jira_configured():
        raise HTTPException(status_code=503, detail="Credenciais Jira não configuradas")

    jira_url = getattr(settings, "JIRA_URL", "").rstrip("/")
    jira_email = getattr(settings, "JIRA_EMAIL", "")
    jira_token = getattr(settings, "JIRA_API_TOKEN", "")
    project_key = getattr(settings, "JIRA_PROJECT_KEY", "")

    creds = base64.b64encode(f"{jira_email}:{jira_token}".encode()).decode()

    priority_name = _SEVERITY_TO_JIRA_PRIORITY.get(
        (req.severity or "").upper(), "Medium"
    )

    payload = {
        "fields": {
            "project": {"key": project_key},
            "summary": req.title,
            "description": {
                "type": "doc",
                "version": 1,
                "content": [
                    {
                        "type": "paragraph",
                        "content": [{"type": "text", "text": req.content or ""}],
                    }
                ],
            },
            "issuetype": {"name": req.issuetype},
            "priority": {"name": priority_name},
        }
    }

    headers = {
        "Authorization": f"Basic {creds}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    async with aiohttp.ClientSession() as session:
        async with session.post(
            f"{jira_url}/rest/api/3/issue",
            json=payload,
            headers=headers,
        ) as resp:
            body = await resp.json()
            if resp.status not in (200, 201):
                logger.warning("Jira API error %s: %s", resp.status, body)
                raise HTTPException(status_code=502, detail=f"Jira API error {resp.status}")
            issue_key = body.get("key", "")
            issue_url = f"{jira_url}/browse/{issue_key}"
            return {"key": issue_key, "url": issue_url}


# ---------------------------------------------------------------------------
# POST /slack/export
# ---------------------------------------------------------------------------


@integrations_router.post("/slack/export")
async def slack_export(
    req: SlackExportRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    webhook_url = _slack_webhook()
    if not webhook_url:
        raise HTTPException(status_code=503, detail="SLACK_WEBHOOK_URL não configurada")

    severity_upper = (req.severity or "").upper()
    color = _SEVERITY_TO_SLACK_COLOR.get(severity_upper, "#64748b")
    content_preview = (req.content or "")[:500]

    blocks = [
        {
            "type": "header",
            "text": {"type": "plain_text", "text": req.title, "emoji": True},
        }
    ]

    context_elements = []
    if req.severity:
        context_elements.append(
            {"type": "mrkdwn", "text": f"*Severity:* {req.severity.upper()}"}
        )
    if req.target:
        context_elements.append(
            {"type": "mrkdwn", "text": f"*Target:* {req.target}"}
        )
    if context_elements:
        blocks.append({"type": "context", "elements": context_elements})

    blocks.append(
        {
            "type": "section",
            "text": {"type": "mrkdwn", "text": content_preview or "_Sem conteúdo_"},
        }
    )

    payload = {
        "attachments": [
            {
                "color": color,
                "blocks": blocks,
            }
        ]
    }

    async with aiohttp.ClientSession() as session:
        async with session.post(webhook_url, json=payload) as resp:
            text = await resp.text()
            if resp.status != 200 or text.strip() != "ok":
                logger.warning("Slack webhook error %s: %s", resp.status, text[:200])
                raise HTTPException(status_code=502, detail=f"Slack webhook error {resp.status}")
    return {"ok": True}


# ---------------------------------------------------------------------------
# POST /github/issue — Create a GitHub Issue for a finding
# ---------------------------------------------------------------------------

_SEV_LABEL_MAP = {
    "critical": "severity: critical",
    "high":     "severity: high",
    "medium":   "severity: medium",
    "low":      "severity: low",
    "info":     "severity: info",
}


@integrations_router.post("/github/issue")
async def create_github_issue(
    req: GithubIssueRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    token = getattr(settings, "GITHUB_TOKEN", "")
    repo = getattr(settings, "GITHUB_REPO", "")
    if not token or not repo:
        raise HTTPException(status_code=400, detail="GITHUB_TOKEN and GITHUB_REPO must be configured")
    if "/" not in repo:
        raise HTTPException(status_code=400, detail="GITHUB_REPO must be in 'owner/repo' format")

    labels = list(req.labels or [])
    sev_label = _SEV_LABEL_MAP.get(req.severity or "medium")
    if sev_label and sev_label not in labels:
        labels.append(sev_label)
    labels.append("pentest-arsenal")

    payload = {
        "title": req.title,
        "body": req.body,
        "labels": labels,
    }

    url = f"https://api.github.com/repos/{repo}/issues"
    headers = {
        "Authorization": f"token {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
    }

    async with aiohttp.ClientSession() as session:
        async with session.post(url, json=payload, headers=headers) as resp:
            data = await resp.json()
            if resp.status not in (200, 201):
                detail = data.get("message", f"GitHub API error {resp.status}")
                raise HTTPException(status_code=resp.status, detail=detail)
            return {
                "ok": True,
                "issue_number": data.get("number"),
                "html_url": data.get("html_url"),
                "title": data.get("title"),
            }


# ---------------------------------------------------------------------------
# GET /status
# ---------------------------------------------------------------------------


@integrations_router.get("/status")
async def integrations_status(
    _: UserInDB = Depends(get_current_user),
) -> dict:
    return {
        "notion": bool(_notion_key() and _notion_db()),
        "jira": _jira_configured(),
        "slack": bool(_slack_webhook()),
        "github": bool(getattr(settings, "GITHUB_TOKEN", "") and getattr(settings, "GITHUB_REPO", "")),
    }


# ---------------------------------------------------------------------------
# PUT /config  — persist integration API keys at runtime
# ---------------------------------------------------------------------------

_INTEGRATION_KEYS = [
    "NOTION_API_KEY",
    "NOTION_DATABASE_ID",
    "JIRA_URL",
    "JIRA_EMAIL",
    "JIRA_API_TOKEN",
    "JIRA_PROJECT_KEY",
    "SLACK_WEBHOOK_URL",
    "GITHUB_TOKEN",
    "GITHUB_REPO",
]


@integrations_router.put("/config")
async def update_integrations_config(
    req: IntegrationsConfigRequest,
    _: UserInDB = Depends(require_admin),
) -> dict:
    """Store integration keys in settings at runtime (in-memory; restart to persist via .env)."""
    for key in _INTEGRATION_KEYS:
        value = getattr(req, key, None)
        if value is not None:
            object.__setattr__(settings, key, value)
    return {"ok": True}


@integrations_router.get("/config")
async def get_integrations_config(
    _: UserInDB = Depends(require_admin),
) -> dict:
    """Return current integration config (masks secret values)."""
    def mask(v: str) -> str:
        if not v:
            return ""
        if len(v) <= 8:
            return "••••••••"
        return v[:4] + "••••••••" + v[-2:]

    return {
        "NOTION_API_KEY":     mask(getattr(settings, "NOTION_API_KEY", "")),
        "NOTION_DATABASE_ID": getattr(settings, "NOTION_DATABASE_ID", ""),
        "JIRA_URL":           getattr(settings, "JIRA_URL", ""),
        "JIRA_EMAIL":         getattr(settings, "JIRA_EMAIL", ""),
        "JIRA_API_TOKEN":     mask(getattr(settings, "JIRA_API_TOKEN", "")),
        "JIRA_PROJECT_KEY":   getattr(settings, "JIRA_PROJECT_KEY", ""),
        "SLACK_WEBHOOK_URL":  mask(getattr(settings, "SLACK_WEBHOOK_URL", "")),
        "GITHUB_TOKEN":       mask(getattr(settings, "GITHUB_TOKEN", "")),
        "GITHUB_REPO":        getattr(settings, "GITHUB_REPO", ""),
    }
