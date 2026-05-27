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
    DEFECTDOJO_URL: Optional[str] = None
    DEFECTDOJO_API_KEY: Optional[str] = None
    DEFECTDOJO_PRODUCT_ID: Optional[str] = None
    SPLUNK_HEC_URL: Optional[str] = None
    SPLUNK_HEC_TOKEN: Optional[str] = None
    SPLUNK_INDEX: Optional[str] = None
    ELASTIC_URL: Optional[str] = None
    ELASTIC_API_KEY: Optional[str] = None
    ELASTIC_INDEX: Optional[str] = None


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
# POST /defectdojo/export — push findings to DefectDojo v2 API
# ---------------------------------------------------------------------------


class DefectDojoExportRequest(BaseModel):
    findings: list[dict]
    engagement_name: str = "PentestArsenal Import"
    product_id: Optional[str] = None  # overrides settings value


_DD_SEVERITY = {"critical": "Critical", "high": "High", "medium": "Medium", "low": "Low", "info": "Info"}


@integrations_router.post("/defectdojo/export")
async def defectdojo_export(
    req: DefectDojoExportRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    base_url = getattr(settings, "DEFECTDOJO_URL", "").rstrip("/")
    api_key  = getattr(settings, "DEFECTDOJO_API_KEY", "")
    product_id = req.product_id or getattr(settings, "DEFECTDOJO_PRODUCT_ID", "")

    if not base_url or not api_key:
        raise HTTPException(status_code=400, detail="DEFECTDOJO_URL and DEFECTDOJO_API_KEY must be configured")
    if not product_id:
        raise HTTPException(status_code=400, detail="DEFECTDOJO_PRODUCT_ID must be configured")

    headers = {"Authorization": f"Token {api_key}", "Content-Type": "application/json"}
    created, errors = 0, []

    async with aiohttp.ClientSession() as session:
        # Create a new engagement
        eng_payload = {
            "name": req.engagement_name,
            "product": int(product_id),
            "target_start": str(date.today()),
            "target_end":   str(date.today()),
            "status": "In Progress",
            "engagement_type": "CI/CD",
        }
        async with session.post(f"{base_url}/api/v2/engagements/", json=eng_payload, headers=headers) as r:
            if r.status not in (200, 201):
                detail = (await r.json().catch(lambda _: {})).get("detail", f"HTTP {r.status}")
                raise HTTPException(status_code=502, detail=f"DefectDojo engagement create failed: {detail}")
            eng = await r.json()
            engagement_id = eng["id"]

        # Import findings
        for f in req.findings:
            finding_payload = {
                "title": f.get("title", "Untitled"),
                "description": f.get("description", ""),
                "severity": _DD_SEVERITY.get((f.get("severity") or "info").lower(), "Info"),
                "test": engagement_id,
                "numerical_severity": {"Critical": 4, "High": 3, "Medium": 2, "Low": 1, "Info": 0}[
                    _DD_SEVERITY.get((f.get("severity") or "info").lower(), "Info")
                ],
                "active": f.get("status", "open") not in ("resolved", "false_positive"),
                "false_p": f.get("status") == "false_positive",
                "duplicate": f.get("status") == "duplicate",
                "out_of_scope": False,
                "verified": f.get("status") in ("confirmed", "reported", "resolved"),
                "mitigation": f.get("remediation", ""),
                "references": f.get("url", ""),
                "engagement": engagement_id,
            }
            async with session.post(f"{base_url}/api/v2/findings/", json=finding_payload, headers=headers) as r:
                if r.status in (200, 201):
                    created += 1
                else:
                    errors.append(f"{f.get('title', '?')}: HTTP {r.status}")

    return {"ok": True, "engagement_id": engagement_id, "created": created, "errors": errors}


# ---------------------------------------------------------------------------
# POST /splunk/push — push findings to Splunk HEC
# ---------------------------------------------------------------------------


class SiemExportRequest(BaseModel):
    findings: list[dict]
    source: str = "pentest-arsenal"


@integrations_router.post("/splunk/push")
async def splunk_push(
    req: SiemExportRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    from datetime import datetime, timezone as tz
    hec_url   = getattr(settings, "SPLUNK_HEC_URL", "").rstrip("/")
    hec_token = getattr(settings, "SPLUNK_HEC_TOKEN", "")
    index     = getattr(settings, "SPLUNK_INDEX", "pentest-arsenal")

    if not hec_url or not hec_token:
        raise HTTPException(status_code=400, detail="SPLUNK_HEC_URL and SPLUNK_HEC_TOKEN must be configured")

    events = []
    for f in req.findings:
        events.append({
            "time": datetime.now(tz.utc).timestamp(),
            "index": index,
            "source": req.source,
            "sourcetype": "pentest:finding",
            "event": {
                "id": f.get("id"), "title": f.get("title"), "severity": f.get("severity"),
                "status": f.get("status"), "url": f.get("url"), "cwe": f.get("cwe"),
                "cvss": f.get("cvss"), "project_id": f.get("project_id"),
                "createdAt": f.get("createdAt"),
            },
        })

    # Splunk HEC accepts newline-delimited JSON
    body = "\n".join(__import__("json").dumps(e) for e in events)
    headers = {"Authorization": f"Splunk {hec_token}", "Content-Type": "application/json"}

    async with aiohttp.ClientSession() as session:
        async with session.post(f"{hec_url}/services/collector/event", data=body, headers=headers) as r:
            if r.status not in (200, 201):
                detail = await r.text()
                raise HTTPException(status_code=502, detail=f"Splunk HEC error {r.status}: {detail[:200]}")
    return {"ok": True, "events_sent": len(events)}


# ---------------------------------------------------------------------------
# POST /elastic/push — bulk index findings into Elasticsearch
# ---------------------------------------------------------------------------


@integrations_router.post("/elastic/push")
async def elastic_push(
    req: SiemExportRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    import json as _json
    elastic_url = getattr(settings, "ELASTIC_URL", "").rstrip("/")
    api_key     = getattr(settings, "ELASTIC_API_KEY", "")
    index       = getattr(settings, "ELASTIC_INDEX", "pentest-arsenal")

    if not elastic_url or not api_key:
        raise HTTPException(status_code=400, detail="ELASTIC_URL and ELASTIC_API_KEY must be configured")

    lines = []
    for f in req.findings:
        meta = _json.dumps({"index": {"_index": index}})
        doc  = _json.dumps({
            "@timestamp": f.get("createdAt") or __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
            "id": f.get("id"), "title": f.get("title"), "severity": f.get("severity"),
            "status": f.get("status"), "url": f.get("url"), "cwe": f.get("cwe"),
            "cvss": f.get("cvss"), "project_id": f.get("project_id"),
            "description": (f.get("description") or "")[:2000],
        })
        lines.extend([meta, doc])

    body = "\n".join(lines) + "\n"
    headers = {
        "Authorization": f"ApiKey {api_key}",
        "Content-Type": "application/x-ndjson",
    }

    async with aiohttp.ClientSession() as session:
        async with session.post(f"{elastic_url}/_bulk", data=body, headers=headers) as r:
            if r.status not in (200, 201):
                detail = await r.text()
                raise HTTPException(status_code=502, detail=f"Elasticsearch bulk error {r.status}: {detail[:200]}")
            resp = await r.json()
            if resp.get("errors"):
                err_count = sum(1 for item in resp.get("items", []) if item.get("index", {}).get("error"))
                return {"ok": err_count == 0, "indexed": len(req.findings), "errors": err_count}
    return {"ok": True, "indexed": len(req.findings)}


# ---------------------------------------------------------------------------
# GET /status
# ---------------------------------------------------------------------------


@integrations_router.get("/status")
async def integrations_status(
    _: UserInDB = Depends(get_current_user),
) -> dict:
    return {
        "notion":     bool(_notion_key() and _notion_db()),
        "jira":       _jira_configured(),
        "slack":      bool(_slack_webhook()),
        "github":     bool(getattr(settings, "GITHUB_TOKEN", "") and getattr(settings, "GITHUB_REPO", "")),
        "defectdojo": bool(getattr(settings, "DEFECTDOJO_URL", "") and getattr(settings, "DEFECTDOJO_API_KEY", "")),
        "splunk":     bool(getattr(settings, "SPLUNK_HEC_URL", "") and getattr(settings, "SPLUNK_HEC_TOKEN", "")),
        "elastic":    bool(getattr(settings, "ELASTIC_URL", "") and getattr(settings, "ELASTIC_API_KEY", "")),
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
    "DEFECTDOJO_URL",
    "DEFECTDOJO_API_KEY",
    "DEFECTDOJO_PRODUCT_ID",
    "SPLUNK_HEC_URL",
    "SPLUNK_HEC_TOKEN",
    "SPLUNK_INDEX",
    "ELASTIC_URL",
    "ELASTIC_API_KEY",
    "ELASTIC_INDEX",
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
        "DEFECTDOJO_URL":     getattr(settings, "DEFECTDOJO_URL", ""),
        "DEFECTDOJO_API_KEY": mask(getattr(settings, "DEFECTDOJO_API_KEY", "")),
        "DEFECTDOJO_PRODUCT_ID": getattr(settings, "DEFECTDOJO_PRODUCT_ID", ""),
        "SPLUNK_HEC_URL":     getattr(settings, "SPLUNK_HEC_URL", ""),
        "SPLUNK_HEC_TOKEN":   mask(getattr(settings, "SPLUNK_HEC_TOKEN", "")),
        "SPLUNK_INDEX":       getattr(settings, "SPLUNK_INDEX", "pentest-arsenal"),
        "ELASTIC_URL":        getattr(settings, "ELASTIC_URL", ""),
        "ELASTIC_API_KEY":    mask(getattr(settings, "ELASTIC_API_KEY", "")),
        "ELASTIC_INDEX":      getattr(settings, "ELASTIC_INDEX", "pentest-arsenal"),
    }
