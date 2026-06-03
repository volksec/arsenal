"""
Nuclei custom template management — upload, list, delete .yaml templates.
Templates are stored in DATA_DIR/nuclei_templates/.
"""
from __future__ import annotations

import os
import re
from pathlib import Path
import yaml

import aiofiles
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from auth import UserInDB, get_current_user, require_admin
from config import settings

templates_router = APIRouter(prefix="/api/nuclei-templates", tags=["nuclei-templates"])

_SAFE_NAME = re.compile(r"[^\w\-. ]")
_MAX_BYTES = 512 * 1024  # 512 KB per template


def _templates_dir() -> Path:
    d = Path(settings.DATA_DIR) / "nuclei_templates"
    d.mkdir(parents=True, exist_ok=True)
    return d


@templates_router.get("/")
async def list_templates(_: UserInDB = Depends(get_current_user)) -> list[dict]:
    d = _templates_dir()
    result = []
    for f in sorted(d.iterdir()):
        if f.is_file() and f.suffix in (".yaml", ".yml"):
            result.append({
                "name": f.name,
                "size_bytes": f.stat().st_size,
                "path": str(f),
            })
    return result


@templates_router.post("/upload", status_code=201)
async def upload_template(
    file: UploadFile = File(...),
    _: UserInDB = Depends(get_current_user),
) -> dict:
    d = _templates_dir()
    raw_name = file.filename or "template.yaml"
    safe = _SAFE_NAME.sub("_", raw_name)
    if not safe.endswith((".yaml", ".yml")):
        safe += ".yaml"

    content = await file.read(_MAX_BYTES + 1)
    if len(content) > _MAX_BYTES:
        raise HTTPException(status_code=413, detail="Template file exceeds 512 KB limit")

    # Parse and validate YAML structure — yaml.safe_load prevents code execution
    text = content.decode("utf-8", errors="replace")
    try:
        template_data = yaml.safe_load(text)
    except yaml.YAMLError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid YAML: {exc}")
    if not isinstance(template_data, dict):
        raise HTTPException(status_code=400, detail="Template must be a YAML mapping")
    if "id" not in template_data or "info" not in template_data:
        raise HTTPException(status_code=400, detail="Invalid Nuclei template: must contain 'id' and 'info' fields")

    dest = d / safe
    async with aiofiles.open(str(dest), "wb") as f:
        await f.write(content)

    return {"name": dest.name, "size_bytes": dest.stat().st_size, "path": str(dest)}


@templates_router.delete("/{filename}", status_code=204)
async def delete_template(
    filename: str,
    _: UserInDB = Depends(require_admin),
) -> None:
    d = _templates_dir()
    safe = _SAFE_NAME.sub("_", filename)
    target = d / safe
    try:
        target.resolve().relative_to(d.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid path")
    if not target.exists():
        raise HTTPException(status_code=404, detail="Template not found")
    target.unlink()


@templates_router.get("/{filename}/content")
async def get_template_content(
    filename: str,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    d = _templates_dir()
    safe = _SAFE_NAME.sub("_", filename)
    target = d / safe
    try:
        target.resolve().relative_to(d.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid path")
    if not target.exists():
        raise HTTPException(status_code=404, detail="Template not found")
    async with aiofiles.open(str(target), "r", encoding="utf-8", errors="replace") as f:
        content = await f.read()
    return {"name": target.name, "content": content}
