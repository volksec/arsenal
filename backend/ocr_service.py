"""
OCR extraction router for PentestArsenal.
Exports: ocr_router (APIRouter prefix="/api/ocr")
"""
from __future__ import annotations

import base64
import binascii
import io
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import UserInDB, get_current_user

ocr_router = APIRouter(prefix="/api/ocr", tags=["ocr"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB

# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class OcrExtractRequest(BaseModel):
    image_b64: str
    lang: str = "por+eng"


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@ocr_router.get("/status")
async def ocr_status():
    """Check if pytesseract and the Tesseract binary are available. No auth required."""
    try:
        import pytesseract  # noqa: F401
    except ImportError:
        return {"available": False, "tesseract_version": None}

    try:
        version = str(pytesseract.get_tesseract_version())
        return {"available": True, "tesseract_version": version}
    except Exception:
        return {"available": False, "tesseract_version": None}


@ocr_router.post("/extract")
async def ocr_extract(
    req: OcrExtractRequest,
    _current_user: UserInDB = Depends(get_current_user),
):
    """Extract text from a base64-encoded image using Tesseract OCR."""

    # ── Import guards ──────────────────────────────────────────────────────
    try:
        import pytesseract
        from PIL import Image
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail="pytesseract não instalado. Execute: pip install pytesseract Pillow",
        )

    # ── Validate input ─────────────────────────────────────────────────────
    if not req.image_b64 or not req.image_b64.strip():
        raise HTTPException(status_code=422, detail="image_b64 não pode ser vazio")

    # Strip data URI prefix if present: data:image/png;base64,...
    raw_b64 = req.image_b64
    if raw_b64.startswith("data:"):
        match = re.match(r"data:[^;]+;base64,(.+)", raw_b64, re.DOTALL)
        if match:
            raw_b64 = match.group(1)
        else:
            raise HTTPException(
                status_code=422,
                detail="Formato de data URI inválido",
            )

    # Decode base64
    try:
        image_bytes = base64.b64decode(raw_b64, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(
            status_code=422,
            detail="base64 inválido ou corrompido",
        )

    # Size check (10 MB)
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Imagem excede o limite de {MAX_IMAGE_BYTES // (1024 * 1024)} MB",
        )

    # ── Open image ─────────────────────────────────────────────────────────
    try:
        image = Image.open(io.BytesIO(image_bytes))
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Não foi possível abrir a imagem: {exc}",
        )

    # ── Run OCR ────────────────────────────────────────────────────────────
    try:
        text: str = pytesseract.image_to_string(
            image,
            lang=req.lang,
            config="--psm 6",
        )
    except pytesseract.TesseractNotFoundError:
        raise HTTPException(
            status_code=503,
            detail="Tesseract OCR não encontrado. Instale de https://github.com/UB-Mannheim/tesseract/wiki",
        )
    except Exception as exc:
        # Check if underlying error is a missing-binary error
        err_str = str(exc).lower()
        if "tesseract" in err_str and ("not found" in err_str or "no such file" in err_str):
            raise HTTPException(
                status_code=503,
                detail="Tesseract OCR não encontrado. Instale de https://github.com/UB-Mannheim/tesseract/wiki",
            )
        raise HTTPException(
            status_code=500,
            detail=f"Erro ao executar OCR: {exc}",
        )

    text = text or ""
    return {"text": text, "char_count": len(text)}
