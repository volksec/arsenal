"""
AI Assistant router for PentestArsenal Backend.
Proxies requests to the Anthropic Messages API using aiohttp.
Exports: ai_router (APIRouter with prefix="/api/ai")
"""
from __future__ import annotations

import logging
from typing import Optional

import aiohttp
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import UserInDB, get_current_user
from config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Settings shim – read ANTHROPIC_API_KEY and AI_MODEL from Settings,
# falling back to sensible defaults if the fields don't exist yet.
# ---------------------------------------------------------------------------

ANTHROPIC_API_KEY: str = getattr(settings, "ANTHROPIC_API_KEY", "")
AI_MODEL: str = getattr(settings, "AI_MODEL", "claude-haiku-4-5-20251001")

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
ANTHROPIC_VERSION = "2023-06-01"
MAX_TOKENS = 1024
TIMEOUT_SECS = 15

SYSTEM_PROMPT = (
    "You are a security assistant for an authorized penetration testing and bug bounty "
    "hunting toolkit. Help with technical security analysis, payload suggestions, and "
    "vulnerability writeups. Be concise and technical. Always note when techniques "
    "should only be used in authorized environments."
)

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------


class ChatMessage(BaseModel):
    role: str  # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    context: Optional[str] = None


# ---------------------------------------------------------------------------
# Router
# ---------------------------------------------------------------------------

ai_router = APIRouter(prefix="/api/ai", tags=["ai"])


@ai_router.get("/status")
async def ai_status(_: UserInDB = Depends(get_current_user)) -> dict:
    """Return whether the AI assistant is available (API key configured)."""
    key = ANTHROPIC_API_KEY
    return {
        "available": bool(key and key.strip()),
        "model": AI_MODEL,
    }


@ai_router.post("/chat")
async def ai_chat(
    req: ChatRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    """
    Forward a conversation to the Anthropic Messages API and return the reply.

    - If ``context`` is provided it is prepended to the last user message.
    - Returns ``{"reply": str}`` on success.
    - Raises 503 when no API key is configured.
    - Raises 502 on upstream Anthropic errors.
    - Raises 429 on rate-limit responses.
    """
    key = ANTHROPIC_API_KEY
    if not key or not key.strip():
        raise HTTPException(
            status_code=503,
            detail="Assistente IA indisponível. Configure ANTHROPIC_API_KEY no backend.",
        )

    if not req.messages:
        raise HTTPException(status_code=400, detail="messages cannot be empty")

    # Build the messages list, injecting context into the last user message.
    messages: list[dict] = []
    for i, msg in enumerate(req.messages):
        role = msg.role
        content = msg.content

        # Prepend context to the last user message only
        if (
            req.context
            and req.context.strip()
            and i == len(req.messages) - 1
            and role == "user"
        ):
            content = f"[Contexto: {req.context.strip()}]\n\n{content}"

        messages.append({"role": role, "content": content})

    # Truncate to at most 20 messages to stay within token budget
    if len(messages) > 20:
        messages = messages[-20:]

    payload = {
        "model": AI_MODEL,
        "max_tokens": MAX_TOKENS,
        "system": SYSTEM_PROMPT,
        "messages": messages,
    }

    headers = {
        "x-api-key": key.strip(),
        "anthropic-version": ANTHROPIC_VERSION,
        "content-type": "application/json",
    }

    timeout = aiohttp.ClientTimeout(total=TIMEOUT_SECS)

    try:
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.post(ANTHROPIC_URL, json=payload, headers=headers) as resp:
                status_code = resp.status

                if status_code == 200:
                    data = await resp.json()
                    # Extract text from first content block
                    try:
                        reply = data["content"][0]["text"]
                    except (KeyError, IndexError, TypeError) as exc:
                        logger.error("Unexpected Anthropic response shape: %s | %s", data, exc)
                        raise HTTPException(
                            status_code=502,
                            detail="Resposta inesperada da API Anthropic.",
                        ) from exc
                    return {"reply": reply}

                if status_code == 401:
                    logger.warning("Anthropic API returned 401 — invalid key")
                    raise HTTPException(
                        status_code=503,
                        detail="Chave API inválida. Verifique ANTHROPIC_API_KEY.",
                    )

                if status_code == 429:
                    error_body: dict = {}
                    try:
                        error_body = await resp.json()
                    except Exception:
                        pass
                    detail = (
                        error_body.get("error", {}).get("message")
                        or "Rate limit atingido. Tente novamente mais tarde."
                    )
                    raise HTTPException(status_code=429, detail=detail)

                # Generic upstream error
                error_body = {}
                try:
                    error_body = await resp.json()
                except Exception:
                    pass
                detail = (
                    error_body.get("error", {}).get("message")
                    or f"Erro da API Anthropic (HTTP {status_code})."
                )
                logger.error("Anthropic API error %d: %s", status_code, detail)
                raise HTTPException(status_code=502, detail=detail)

    except HTTPException:
        raise
    except aiohttp.ClientConnectorError as exc:
        logger.error("Could not connect to Anthropic API: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="Não foi possível conectar à API Anthropic.",
        ) from exc
    except TimeoutError as exc:
        logger.error("Anthropic API request timed out")
        raise HTTPException(
            status_code=504,
            detail="Timeout ao chamar a API Anthropic. Tente novamente.",
        ) from exc
    except aiohttp.ClientError as exc:
        logger.error("aiohttp error calling Anthropic API: %s", exc)
        raise HTTPException(
            status_code=502,
            detail=f"Erro de conexão com a API Anthropic: {exc}",
        ) from exc
