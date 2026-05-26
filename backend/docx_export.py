"""
DOCX report export for PentestArsenal.
Generates Word documents from structured finding data.
"""
from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from auth import UserInDB, get_current_user

docx_router = APIRouter(prefix="/api/docx", tags=["docx"])


class FindingModel(BaseModel):
    title: str
    severity: str = "info"
    status: str = "open"
    description: Optional[str] = None
    steps_to_reproduce: Optional[str] = None
    impact: Optional[str] = None
    recommendation: Optional[str] = None
    url: Optional[str] = None
    cvss: Optional[str] = None
    cwe: Optional[str] = None


class DocxReportRequest(BaseModel):
    title: str = "Pentest Report"
    target: Optional[str] = None
    executive_summary: Optional[str] = None
    findings: list[FindingModel] = []
    language: str = "pt"


SEV_ORDER = ["critical", "high", "medium", "low", "info"]

SEV_COLORS = {
    "critical": "CC0000",
    "high":     "E84C3D",
    "medium":   "F1C40F",
    "low":      "3498DB",
    "info":     "95A5A6",
}


@docx_router.get("/status")
async def docx_status() -> dict:
    try:
        import docx  # noqa: F401
        return {"available": True}
    except ImportError:
        return {"available": False, "reason": "python-docx not installed"}


@docx_router.post("/report")
async def export_docx(
    req: DocxReportRequest,
    _: UserInDB = Depends(get_current_user),
) -> StreamingResponse:
    try:
        from docx import Document
        from docx.shared import Pt, RGBColor, Inches
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        from docx.oxml.ns import qn
        from docx.oxml import OxmlElement
    except ImportError:
        from fastapi import HTTPException
        raise HTTPException(status_code=503, detail="python-docx not installed")

    doc = Document()

    # --- Styles ---
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    # --- Title page ---
    title_para = doc.add_heading(req.title, 0)
    title_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if req.target:
        sub = doc.add_paragraph(f"Target: {req.target}")
        sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
        sub.runs[0].font.color.rgb = RGBColor(0x6B, 0x72, 0x80)
    date_para = doc.add_paragraph(datetime.now(timezone.utc).strftime("%B %d, %Y"))
    date_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    date_para.runs[0].font.color.rgb = RGBColor(0x9C, 0xA3, 0xAF)
    doc.add_page_break()

    # --- Executive Summary ---
    doc.add_heading("Executive Summary", 1)
    if req.executive_summary:
        doc.add_paragraph(req.executive_summary)
    else:
        sev_counts = {}
        for f in req.findings:
            sev_counts[f.severity] = sev_counts.get(f.severity, 0) + 1
        counts_str = ", ".join(
            f"{sev_counts.get(s, 0)} {s}" for s in SEV_ORDER if sev_counts.get(s, 0) > 0
        )
        doc.add_paragraph(
            f"This report documents {len(req.findings)} findings identified during the security assessment"
            + (f" of {req.target}" if req.target else "")
            + f". Severity distribution: {counts_str}."
        )

    # --- Findings Summary Table ---
    doc.add_heading("Findings Summary", 1)
    if req.findings:
        table = doc.add_table(rows=1, cols=3)
        table.style = "Table Grid"
        hdr = table.rows[0].cells
        hdr[0].text = "#"
        hdr[1].text = "Title"
        hdr[2].text = "Severity"
        for cell in hdr:
            for run in cell.paragraphs[0].runs:
                run.bold = True

        sorted_findings = sorted(
            req.findings,
            key=lambda f: SEV_ORDER.index(f.severity) if f.severity in SEV_ORDER else 99,
        )
        for i, f in enumerate(sorted_findings, 1):
            row = table.add_row().cells
            row[0].text = str(i)
            row[1].text = f.title
            row[2].text = f.severity.upper()
            # Color severity cell
            sev_color = SEV_COLORS.get(f.severity, "95A5A6")
            tc = row[2]._tc
            tcPr = tc.get_or_add_tcPr()
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:color"), "auto")
            shd.set(qn("w:fill"), sev_color)
            tcPr.append(shd)
            run = row[2].paragraphs[0].runs[0] if row[2].paragraphs[0].runs else row[2].paragraphs[0].add_run(f.severity.upper())
            run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
            run.bold = True

    # --- Detailed Findings ---
    doc.add_page_break()
    doc.add_heading("Detailed Findings", 1)

    for i, f in enumerate(sorted_findings if req.findings else [], 1):
        sev_hex = SEV_COLORS.get(f.severity, "95A5A6")
        r, g, b = int(sev_hex[0:2], 16), int(sev_hex[2:4], 16), int(sev_hex[4:6], 16)

        heading = doc.add_heading(f"{i}. {f.title}", 2)
        heading.runs[0].font.color.rgb = RGBColor(r, g, b)

        def labeled(label, value):
            if not value:
                return
            p = doc.add_paragraph()
            run = p.add_run(f"{label}: ")
            run.bold = True
            p.add_run(value)

        labeled("Severity", f.severity.upper())
        labeled("Status", f.status)
        if f.url:
            labeled("URL", f.url)
        if f.cvss:
            labeled("CVSS", f.cvss)
        if f.cwe:
            labeled("CWE", f.cwe)

        if f.description:
            doc.add_heading("Description", 3)
            doc.add_paragraph(f.description)

        if f.steps_to_reproduce:
            doc.add_heading("Steps to Reproduce", 3)
            doc.add_paragraph(f.steps_to_reproduce)

        if f.impact:
            doc.add_heading("Impact", 3)
            doc.add_paragraph(f.impact)

        if f.recommendation:
            doc.add_heading("Recommendation", 3)
            doc.add_paragraph(f.recommendation)

        if i < len(req.findings):
            doc.add_paragraph("─" * 60).runs[0].font.color.rgb = RGBColor(0x4B, 0x55, 0x63)

    # Stream the document
    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)

    safe_title = req.title.replace(" ", "_").replace("/", "_")[:40]
    filename = f"{safe_title}_report.docx"

    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
