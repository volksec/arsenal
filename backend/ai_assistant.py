"""
AI Assistant router for PentestArsenal Backend.
Supports Anthropic (Claude), OpenAI (ChatGPT) and DeepSeek.
Config is stored in DATA_DIR/ai_config.json so keys can be set via UI without restart.
"""
from __future__ import annotations

import json
import logging
import os
from typing import Optional

import aiohttp
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import UserInDB, get_current_user, require_admin
from config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Config persistence
# ---------------------------------------------------------------------------

_CONFIG_FILE = os.path.join(settings.DATA_DIR, "ai_config.json")

_DEFAULT_MODELS = {
    "anthropic": "claude-haiku-4-5-20251001",
    "openai":    "gpt-4o-mini",
    "deepseek":  "deepseek-chat",
    "ollama":    "llama3.2",
}

_DEFAULT_CONFIG: dict = {
    "provider":       "anthropic",
    "anthropic_key":  getattr(settings, "ANTHROPIC_API_KEY", ""),
    "openai_key":     "",
    "deepseek_key":   "",
    "ollama_url":     "http://localhost:11434",
    "model":          _DEFAULT_MODELS["anthropic"],
}


def _load_config() -> dict:
    if os.path.exists(_CONFIG_FILE):
        try:
            with open(_CONFIG_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            # Merge with defaults so new keys always exist
            return {**_DEFAULT_CONFIG, **data}
        except Exception as exc:
            logger.warning("Failed to load ai_config.json: %s", exc)
    return dict(_DEFAULT_CONFIG)


def _save_config(cfg: dict) -> None:
    os.makedirs(settings.DATA_DIR, exist_ok=True)
    with open(_CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)


# ---------------------------------------------------------------------------
# Provider dispatch
# ---------------------------------------------------------------------------

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
OPENAI_URL    = "https://api.openai.com/v1/chat/completions"
DEEPSEEK_URL  = "https://api.deepseek.com/v1/chat/completions"
OLLAMA_PATH   = "/api/chat"

SYSTEM_PROMPT = (
    "You are a security assistant for an authorized penetration testing and bug bounty "
    "hunting toolkit. Help with technical security analysis, payload suggestions, and "
    "vulnerability writeups. Be concise and technical. Always note when techniques "
    "should only be used in authorized environments."
)

TIMEOUT_SECS = 30
MAX_TOKENS   = 2048


async def _call_anthropic(key: str, model: str, messages: list[dict]) -> str:
    payload = {
        "model": model,
        "max_tokens": MAX_TOKENS,
        "system": SYSTEM_PROMPT,
        "messages": messages,
    }
    headers = {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
    }
    timeout = aiohttp.ClientTimeout(total=TIMEOUT_SECS)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        async with session.post(ANTHROPIC_URL, json=payload, headers=headers) as resp:
            body = await resp.json()
            if resp.status == 200:
                return body["content"][0]["text"]
            err = body.get("error", {}).get("message") or f"HTTP {resp.status}"
            if resp.status == 401:
                raise HTTPException(503, detail="Chave API Anthropic inválida.")
            if resp.status == 429:
                raise HTTPException(429, detail=err)
            raise HTTPException(502, detail=f"Anthropic: {err}")


async def _call_openai_compat(url: str, key: str, model: str, messages: list[dict], provider: str) -> str:
    """Shared logic for OpenAI and DeepSeek (both use OpenAI-compatible API)."""
    msgs_with_system = [{"role": "system", "content": SYSTEM_PROMPT}] + messages
    payload = {
        "model": model,
        "max_tokens": MAX_TOKENS,
        "messages": msgs_with_system,
    }
    headers = {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    timeout = aiohttp.ClientTimeout(total=TIMEOUT_SECS)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        async with session.post(url, json=payload, headers=headers) as resp:
            body = await resp.json()
            if resp.status == 200:
                return body["choices"][0]["message"]["content"]
            err = body.get("error", {}).get("message") or f"HTTP {resp.status}"
            if resp.status == 401:
                raise HTTPException(503, detail=f"Chave API {provider} inválida.")
            if resp.status == 429:
                raise HTTPException(429, detail=err)
            raise HTTPException(502, detail=f"{provider}: {err}")


async def _call_ollama(base_url: str, model: str, messages: list[dict]) -> str:
    """Call local Ollama instance — no API key required."""
    url = base_url.rstrip("/") + OLLAMA_PATH
    msgs = [{"role": "system", "content": SYSTEM_PROMPT}] + messages
    payload = {"model": model, "messages": msgs, "stream": False}
    timeout = aiohttp.ClientTimeout(total=TIMEOUT_SECS)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        async with session.post(url, json=payload) as resp:
            if resp.status == 200:
                body = await resp.json()
                return body["message"]["content"]
            text = await resp.text()
            raise HTTPException(502, detail=f"Ollama ({resp.status}): {text[:200]}")


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    context: Optional[str] = None

class FindingSummary(BaseModel):
    title: str
    severity: str
    url: Optional[str] = None
    description: Optional[str] = None
    remediation: Optional[str] = None
    cvss: Optional[str] = None
    cves: list[str] = []
    cwes: list[str] = []
    vulnType: Optional[str] = None

class GenerateReportRequest(BaseModel):
    findings: list[FindingSummary]
    target: Optional[str] = None
    report_type: str = "pentest"  # pentest | bugbounty | executive
    language: str = "pt"  # pt | en

class AIConfigUpdate(BaseModel):
    provider:      Optional[str] = None
    anthropic_key: Optional[str] = None
    openai_key:    Optional[str] = None
    deepseek_key:  Optional[str] = None
    ollama_url:    Optional[str] = None
    model:         Optional[str] = None
    clear_keys:    list[str] = []

# ---------------------------------------------------------------------------
# Router
# ---------------------------------------------------------------------------

ai_router = APIRouter(prefix="/api/ai", tags=["ai"])


@ai_router.get("/models")
async def list_ollama_models(_: UserInDB = Depends(get_current_user)) -> dict:
    """Return available local Ollama models by querying the Ollama API."""
    cfg = _load_config()
    ollama_url = cfg.get("ollama_url", "http://localhost:11434")
    try:
        timeout = aiohttp.ClientTimeout(total=5)
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.get(f"{ollama_url.rstrip('/')}/api/tags") as resp:
                if resp.status == 200:
                    data = await resp.json()
                    models = [m["name"] for m in data.get("models", [])]
                    return {"models": models, "available": True}
    except Exception:
        pass
    return {"models": [], "available": False}


@ai_router.get("/status")
async def ai_status(_: UserInDB = Depends(get_current_user)) -> dict:
    cfg = _load_config()
    provider = cfg.get("provider", "anthropic")
    if provider == "ollama":
        available = True  # No key needed; connection tested at chat time
    else:
        key_map = {
            "anthropic": cfg.get("anthropic_key", ""),
            "openai":    cfg.get("openai_key", ""),
            "deepseek":  cfg.get("deepseek_key", ""),
        }
        key = key_map.get(provider, "")
        available = bool(key and key.strip())
    return {
        "available":  available,
        "provider":   provider,
        "model":      cfg.get("model", _DEFAULT_MODELS.get(provider, "")),
        "ollama_url": cfg.get("ollama_url", "http://localhost:11434") if provider == "ollama" else None,
    }


@ai_router.get("/config")
async def get_ai_config(_: UserInDB = Depends(get_current_user)) -> dict:
    cfg = _load_config()
    def _mask(k: str) -> str:
        if not k or len(k) < 8:
            return "•" * len(k) if k else ""
        return k[:6] + "••••" + k[-4:]
    return {
        "provider":      cfg.get("provider", "anthropic"),
        "model":         cfg.get("model", ""),
        "anthropic_key": _mask(cfg.get("anthropic_key", "")),
        "openai_key":    _mask(cfg.get("openai_key", "")),
        "deepseek_key":  _mask(cfg.get("deepseek_key", "")),
        "ollama_url":    cfg.get("ollama_url", "http://localhost:11434"),
        "has_anthropic": bool(cfg.get("anthropic_key", "").strip()),
        "has_openai":    bool(cfg.get("openai_key", "").strip()),
        "has_deepseek":  bool(cfg.get("deepseek_key", "").strip()),
    }


@ai_router.put("/config")
async def update_ai_config(
    req: AIConfigUpdate,
    _: UserInDB = Depends(require_admin),
) -> dict:
    cfg = _load_config()

    # Explicit key clearing
    _clearable = {"anthropic_key", "openai_key", "deepseek_key"}
    for k in req.clear_keys:
        if k in _clearable:
            cfg[k] = ""

    if req.provider is not None:
        if req.provider not in ("anthropic", "openai", "deepseek", "ollama"):
            raise HTTPException(400, detail="provider must be anthropic, openai, deepseek, or ollama")
        cfg["provider"] = req.provider
        # Auto-set default model for new provider if model wasn't explicitly provided
        if req.model is None:
            cfg["model"] = _DEFAULT_MODELS.get(req.provider, cfg.get("model", ""))

    # Only update keys if a non-empty value is provided (don't clear on masked re-submit)
    if req.anthropic_key is not None and req.anthropic_key.strip() and "••••" not in req.anthropic_key:
        cfg["anthropic_key"] = req.anthropic_key.strip()
    if req.openai_key is not None and req.openai_key.strip() and "••••" not in req.openai_key:
        cfg["openai_key"] = req.openai_key.strip()
    if req.deepseek_key is not None and req.deepseek_key.strip() and "••••" not in req.deepseek_key:
        cfg["deepseek_key"] = req.deepseek_key.strip()
    if req.model is not None and req.model.strip():
        cfg["model"] = req.model.strip()
    if req.ollama_url is not None and req.ollama_url.strip():
        cfg["ollama_url"] = req.ollama_url.strip()

    _save_config(cfg)
    logger.info("AI config updated: provider=%s model=%s", cfg["provider"], cfg["model"])
    return await get_ai_config(_)


@ai_router.post("/chat")
async def ai_chat(
    req: ChatRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    cfg = _load_config()
    provider = cfg.get("provider", "anthropic")
    model    = cfg.get("model", _DEFAULT_MODELS.get(provider, ""))

    key_map = {
        "anthropic": cfg.get("anthropic_key", ""),
        "openai":    cfg.get("openai_key", ""),
        "deepseek":  cfg.get("deepseek_key", ""),
    }
    key = key_map.get(provider, "").strip()

    if provider != "ollama" and not key:
        raise HTTPException(
            503,
            detail=f"Configure a chave API para o provider '{provider}' nas configurações do AI Assistant.",
        )

    if not req.messages:
        raise HTTPException(400, detail="messages cannot be empty")

    # Build message list (inject context into last user message)
    messages: list[dict] = []
    for i, msg in enumerate(req.messages):
        content = msg.content
        if (
            req.context
            and req.context.strip()
            and i == len(req.messages) - 1
            and msg.role == "user"
        ):
            content = f"[Contexto: {req.context.strip()}]\n\n{content}"
        messages.append({"role": msg.role, "content": content})

    if len(messages) > 20:
        messages = messages[-20:]

    try:
        if provider == "anthropic":
            reply = await _call_anthropic(key, model, messages)
        elif provider == "openai":
            reply = await _call_openai_compat(OPENAI_URL, key, model, messages, "OpenAI")
        elif provider == "deepseek":
            reply = await _call_openai_compat(DEEPSEEK_URL, key, model, messages, "DeepSeek")
        elif provider == "ollama":
            ollama_url = cfg.get("ollama_url", "http://localhost:11434")
            reply = await _call_ollama(ollama_url, model, messages)
        else:
            raise HTTPException(400, detail=f"Provider desconhecido: {provider}")
    except HTTPException:
        raise
    except aiohttp.ClientConnectorError as exc:
        raise HTTPException(502, detail=f"Não foi possível conectar à API {provider}: {exc}") from exc
    except TimeoutError:
        raise HTTPException(504, detail=f"Timeout ao chamar {provider}. Tente novamente.")
    except aiohttp.ClientError as exc:
        raise HTTPException(502, detail=f"Erro de conexão com {provider}: {exc}") from exc

    return {"reply": reply}


@ai_router.post("/generate-report")
async def ai_generate_report(
    req: GenerateReportRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    """Generate a structured pentest / bug-bounty / executive report from a list of findings."""
    cfg = _load_config()
    provider = cfg.get("provider", "anthropic")
    model    = cfg.get("model", _DEFAULT_MODELS.get(provider, ""))
    key_map  = {
        "anthropic": cfg.get("anthropic_key", ""),
        "openai":    cfg.get("openai_key", ""),
        "deepseek":  cfg.get("deepseek_key", ""),
    }
    key = key_map.get(provider, "").strip()

    if provider != "ollama" and not key:
        raise HTTPException(
            503,
            detail="Configure um provider de IA nas configurações do AI Assistant para usar a geração de relatório.",
        )

    if not req.findings:
        raise HTTPException(400, detail="Lista de findings vazia.")

    type_label = {"pentest": "Penetration Test", "bugbounty": "Bug Bounty", "executive": "Executive Summary"}.get(req.report_type, "Security")
    lang_instruction = "Responda APENAS em português do Brasil." if req.language == "pt" else "Respond ONLY in English."

    findings_text = "\n".join([
        f"[{i+1}] {f.severity.upper()} — {f.title}"
        + (f"\n   URL: {f.url}" if f.url else "")
        + (f"\n   Tipo: {f.vulnType}" if f.vulnType else "")
        + (f"\n   CVSS: {f.cvss}" if f.cvss else "")
        + (f"\n   CVEs: {', '.join(f.cves)}" if f.cves else "")
        + (f"\n   CWEs: {', '.join(f.cwes)}" if f.cwes else "")
        + (f"\n   Descrição: {f.description[:300]}..." if f.description and len(f.description) > 300 else (f"\n   Descrição: {f.description}" if f.description else ""))
        + (f"\n   Remediação: {f.remediation[:200]}..." if f.remediation and len(f.remediation) > 200 else (f"\n   Remediação: {f.remediation}" if f.remediation else ""))
        for i, f in enumerate(req.findings)
    ])

    target_info = f"Alvo: {req.target}\n" if req.target else ""

    prompt = f"""{lang_instruction}

Você é um especialista em segurança ofensiva criando um relatório técnico profissional de {type_label}.

{target_info}Findings identificados ({len(req.findings)} total):
{findings_text}

Gere um relatório {type_label} completo em formato Markdown com as seguintes seções:

{"## 1. Sumário Executivo" if req.report_type != "executive" else "## Sumário Executivo"}
{"## 2. Escopo e Metodologia" if req.report_type == "pentest" else ""}
{"## 2. Resumo de Achados" if req.report_type == "bugbounty" else "## Principais Riscos Identificados" if req.report_type == "executive" else ""}
{"## 3. Findings Detalhados" if req.report_type != "executive" else "## Recomendações Estratégicas"}
{"## 4. Análise de Risco" if req.report_type != "executive" else ""}
{"## 5. Recomendações e Remediação" if req.report_type != "executive" else ""}

Para cada finding detalhado inclua: título, severidade, descrição técnica, impacto ao negócio, evidência/PoC resumido, e recomendação de remediação.
Use tabelas para resumos de severidade quando aplicável.
Seja técnico, conciso e profissional.
"""

    messages = [{"role": "user", "content": prompt}]

    try:
        if provider == "anthropic":
            report_md = await _call_anthropic(key, model, messages)
        elif provider == "openai":
            report_md = await _call_openai_compat(OPENAI_URL, key, model, messages, "OpenAI")
        elif provider == "deepseek":
            report_md = await _call_openai_compat(DEEPSEEK_URL, key, model, messages, "DeepSeek")
        elif provider == "ollama":
            ollama_url = cfg.get("ollama_url", "http://localhost:11434")
            report_md = await _call_ollama(ollama_url, model, messages)
        else:
            raise HTTPException(400, detail=f"Provider desconhecido: {provider}")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, detail=f"Erro ao gerar relatório: {exc}") from exc

    return {"report": report_md, "provider": provider, "model": model}


# ---------------------------------------------------------------------------
# POST /triage — suggest severity, CWE, remediation for a finding
# ---------------------------------------------------------------------------

class TriageRequest(BaseModel):
    title: str
    description: str = ""
    url: str = ""
    scope: str = "web"


@ai_router.post("/triage")
async def ai_triage(
    req: TriageRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    """Analyse a finding's title+description and suggest severity, CWE, and remediation."""
    cfg = _load_config()
    provider = cfg.get("provider", "anthropic")
    model    = cfg.get("model", _DEFAULT_MODELS.get(provider, ""))
    key_map  = {
        "anthropic": cfg.get("anthropic_key", ""),
        "openai":    cfg.get("openai_key", ""),
        "deepseek":  cfg.get("deepseek_key", ""),
    }
    key = key_map.get(provider, "").strip()
    if provider != "ollama" and not key:
        raise HTTPException(503, detail="AI Assistant não configurado. Adicione uma chave API nas configurações.")

    prompt = f"""Você é um especialista em segurança ofensiva. Analise o finding abaixo e responda SOMENTE em JSON válido, sem markdown, sem explicações extras.

Finding:
- Título: {req.title}
- Scope: {req.scope}
- URL: {req.url or "N/A"}
- Descrição: {req.description[:800] if req.description else "N/A"}

Responda com este JSON exato:
{{
  "severity": "critical|high|medium|low|info",
  "cvss_estimate": "número de 0.0 a 10.0",
  "cwe": ["CWE-XXX", ...],
  "vuln_type": "nome do tipo de vulnerabilidade",
  "impact": "1-2 frases sobre impacto técnico e de negócio",
  "remediation": "3-5 passos concretos de remediação",
  "confidence": "high|medium|low"
}}"""

    messages = [{"role": "user", "content": prompt}]

    try:
        if provider == "anthropic":
            raw = await _call_anthropic(key, model, messages)
        elif provider == "openai":
            raw = await _call_openai_compat(OPENAI_URL, key, model, messages, "OpenAI")
        elif provider == "deepseek":
            raw = await _call_openai_compat(DEEPSEEK_URL, key, model, messages, "DeepSeek")
        elif provider == "ollama":
            ollama_url = cfg.get("ollama_url", "http://localhost:11434")
            raw = await _call_ollama(ollama_url, model, messages)
        else:
            raise HTTPException(400, detail=f"Provider desconhecido: {provider}")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, detail=f"Erro ao chamar AI: {exc}") from exc

    # Parse JSON from response
    import json as _json
    import re as _re
    try:
        # Strip markdown code fences if present
        clean = _re.sub(r"```(?:json)?|```", "", raw).strip()
        result = _json.loads(clean)
    except Exception:
        # Return raw text if JSON parse fails
        return {"raw": raw, "parse_error": True, "provider": provider}

    return {**result, "provider": provider, "model": model}


# ---------------------------------------------------------------------------
# Helper: get AI client from config (avoids duplicating setup in each endpoint)
# ---------------------------------------------------------------------------

async def _ai_call(messages: list[dict]) -> str:
    cfg = _load_config()
    provider = cfg.get("provider", "anthropic")
    model    = cfg.get("model", _DEFAULT_MODELS.get(provider, ""))
    key_map  = {
        "anthropic": cfg.get("anthropic_key", ""),
        "openai":    cfg.get("openai_key", ""),
        "deepseek":  cfg.get("deepseek_key", ""),
    }
    key = key_map.get(provider, "").strip()
    if provider != "ollama" and not key:
        raise HTTPException(503, detail="AI Assistant não configurado. Adicione uma chave API nas configurações.")

    if provider == "anthropic":
        return await _call_anthropic(key, model, messages)
    elif provider == "openai":
        return await _call_openai_compat(OPENAI_URL, key, model, messages, "OpenAI")
    elif provider == "deepseek":
        return await _call_openai_compat(DEEPSEEK_URL, key, model, messages, "DeepSeek")
    elif provider == "ollama":
        ollama_url = cfg.get("ollama_url", "http://localhost:11434")
        return await _call_ollama(ollama_url, model, messages)
    raise HTTPException(400, detail=f"Provider desconhecido: {provider}")


# ---------------------------------------------------------------------------
# POST /ai/analyze-diff — AI analysis of scan diff
# ---------------------------------------------------------------------------

class DiffAnalysisRequest(BaseModel):
    target: str
    diff: dict
    language: str = "pt"


@ai_router.post("/analyze-diff")
async def ai_analyze_diff(
    req: DiffAnalysisRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    """Send recon diff to AI for analysis and risk assessment."""
    diff = req.diff
    lang = "Portuguese (Brazil)" if req.language == "pt" else "English"

    new_subs  = diff.get("subdomains", {}).get("new", [])
    gone_subs = diff.get("subdomains", {}).get("removed", [])
    new_vulns = diff.get("vulnerabilities", {}).get("new", [])
    gone_vulns= diff.get("vulnerabilities", {}).get("resolved", [])
    new_ports = diff.get("ports", {}).get("new", [])
    gone_ports= diff.get("ports", {}).get("removed", [])

    summary_lines = [
        f"Target: {req.target}",
        f"New subdomains: {len(new_subs)} — {', '.join(new_subs[:10])}{'...' if len(new_subs) > 10 else ''}",
        f"Removed subdomains: {len(gone_subs)}",
        f"New vulnerabilities: {len(new_vulns)}",
        f"Resolved vulnerabilities: {len(gone_vulns)}",
        f"New open ports: {len(new_ports)} — {', '.join(new_ports[:10])}",
        f"Closed ports: {len(gone_ports)}",
    ]

    if new_vulns:
        summary_lines.append("\nNew vulnerabilities detail:")
        for v in new_vulns[:10]:
            name = v.get("name") or v.get("template", "")
            sev  = v.get("severity", "?")
            host = v.get("host") or v.get("matched", "")
            summary_lines.append(f"  [{sev.upper()}] {name} — {host}")

    diff_text = "\n".join(summary_lines)

    prompt = f"""You are a senior penetration tester analyzing a recon diff for a security assessment.
Respond in {lang}.

Scan diff summary:
{diff_text}

Provide a structured analysis in Markdown covering:
1. **Risk Assessment** — overall risk change (improved/degraded/neutral) and why
2. **Key Findings** — most important new discoveries that need immediate attention
3. **Attack Surface Changes** — notable expansions or reductions
4. **Recommended Actions** — concrete next steps prioritized by risk

Be concise and actionable. Focus on what matters for an attacker/defender."""

    try:
        reply = await _ai_call([{"role": "user", "content": prompt}])
        return {"analysis": reply, "target": req.target}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, detail=f"Erro ao chamar AI: {exc}") from exc


# ---------------------------------------------------------------------------
# POST /ai/executive-summary — one-click executive summary from findings
# ---------------------------------------------------------------------------

class ExecutiveSummaryRequest(BaseModel):
    findings: list[dict]
    target: Optional[str] = None
    language: str = "pt"
    company: Optional[str] = None


@ai_router.post("/executive-summary")
async def ai_executive_summary(
    req: ExecutiveSummaryRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    """Generate executive summary from a list of findings."""
    if not req.findings:
        raise HTTPException(400, detail="Nenhum finding fornecido.")

    lang = "Portuguese (Brazil)" if req.language == "pt" else "English"

    sev_order = ["critical", "high", "medium", "low", "info"]
    sev_counts: dict = {s: 0 for s in sev_order}
    for f in req.findings:
        s = (f.get("severity") or "info").lower()
        sev_counts[s] = sev_counts.get(s, 0) + 1

    sorted_findings = sorted(
        req.findings,
        key=lambda f: sev_order.index(f.get("severity", "info")) if f.get("severity", "info") in sev_order else 99
    )

    findings_text = ""
    for i, f in enumerate(sorted_findings[:20], 1):
        title = f.get("title", "Untitled")
        sev   = (f.get("severity") or "info").upper()
        desc  = (f.get("description") or "")[:200]
        findings_text += f"{i}. [{sev}] {title}\n   {desc}\n\n"

    sev_summary = ", ".join(f"{v} {k}" for k, v in sev_counts.items() if v > 0)
    target_line = f"for {req.target}" if req.target else ""
    company_line = f"Client: {req.company}" if req.company else ""

    prompt = f"""You are a senior security consultant writing an executive summary for a penetration test report.
Respond in {lang}.
{company_line}
Target: {target_line or 'undisclosed'}
Total findings: {len(req.findings)} ({sev_summary})

Findings:
{findings_text}

Write a professional executive summary (3-5 paragraphs) for a non-technical audience covering:
1. Scope and methodology overview
2. Key risk findings and business impact
3. Overall security posture assessment
4. Strategic recommendations

Do NOT use markdown headers — write it as flowing professional prose paragraphs."""

    try:
        reply = await _ai_call([{"role": "user", "content": prompt}])
        return {"summary": reply, "target": req.target}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, detail=f"Erro ao chamar AI: {exc}") from exc
