"""
PDF export router for PentestArsenal.
Exports: pdf_router (APIRouter prefix="/api/pdf")
"""
from __future__ import annotations

import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel

from auth import UserInDB, get_current_user

pdf_router = APIRouter(prefix="/api/pdf", tags=["pdf"])

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _slugify(text: str) -> str:
    """Convert title to a safe filename slug."""
    slug = text.lower()
    slug = re.sub(r"[^a-z0-9\s-]", "", slug)
    slug = re.sub(r"[\s]+", "-", slug.strip())
    slug = re.sub(r"-+", "-", slug)
    return slug or "report"


_CSS = """
body {
    font-family: 'Helvetica Neue', Arial, sans-serif;
    max-width: 800px;
    margin: 40px auto;
    color: #1a1a1a;
    line-height: 1.6;
    padding: 0 24px;
}
h1 {
    border-bottom: 3px solid #0ea5e9;
    padding-bottom: 8px;
    color: #0f172a;
}
h2 {
    color: #0369a1;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 4px;
}
h3 { color: #1e3a5f; }
code {
    background: #f1f5f9;
    padding: 2px 6px;
    border-radius: 3px;
    font-size: 0.85em;
    font-family: 'Courier New', monospace;
}
pre {
    background: #1e293b;
    color: #e2e8f0;
    padding: 16px;
    border-radius: 6px;
    overflow-x: auto;
    font-size: 0.85em;
    line-height: 1.5;
}
pre code {
    background: transparent;
    padding: 0;
    border-radius: 0;
    color: inherit;
    font-size: inherit;
}
table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 16px;
}
th {
    background: #0ea5e9;
    color: white;
    padding: 8px 12px;
    text-align: left;
    font-size: 0.9em;
}
td {
    border: 1px solid #e2e8f0;
    padding: 8px 12px;
    font-size: 0.9em;
}
tr:nth-child(even) td { background: #f8fafc; }
blockquote {
    border-left: 4px solid #0ea5e9;
    margin: 0;
    padding: 8px 16px;
    background: #f0f9ff;
    color: #334155;
}
a { color: #0ea5e9; }
hr { border: none; border-top: 1px solid #e2e8f0; margin: 24px 0; }
ul, ol { padding-left: 24px; }
li { margin-bottom: 4px; }
"""


def _build_html(title: str, body_html: str) -> str:
    safe_title = title.replace("<", "&lt;").replace(">", "&gt;")
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{safe_title}</title>
  <style>{_CSS}</style>
</head>
<body>
{body_html}
</body>
</html>"""


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class PdfReportRequest(BaseModel):
    title: str
    markdown: str
    theme: Literal["dark", "light"] = "light"


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@pdf_router.get("/status")
async def pdf_status():
    """Check if WeasyPrint is available. No auth required."""
    try:
        import weasyprint  # noqa: F401
        return {"available": True}
    except ImportError:
        return {"available": False}


@pdf_router.post("/report")
async def generate_pdf_report(
    req: PdfReportRequest,
    _current_user: UserInDB = Depends(get_current_user),
):
    """Convert markdown to PDF and return as downloadable file."""
    try:
        import weasyprint
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail="WeasyPrint não instalado. Execute: pip install weasyprint",
        )

    try:
        import markdown as md_lib
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail="markdown não instalado. Execute: pip install markdown",
        )

    # Convert markdown → HTML body
    body_html: str = md_lib.markdown(
        req.markdown,
        extensions=["tables", "fenced_code", "nl2br", "toc"],
    )

    # Wrap in full HTML document
    html_str = _build_html(req.title, body_html)

    # Generate PDF
    try:
        pdf_bytes: bytes = weasyprint.HTML(string=html_str).write_pdf()
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Erro ao gerar PDF: {exc}",
        )

    safe_filename = _slugify(req.title)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_filename}.pdf"',
        },
    )
