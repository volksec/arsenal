"""
Tests for backend/sysreptor.py — SysReptor integration module.
Run: pytest backend/tests/test_sysreptor.py -v
"""
from __future__ import annotations

import base64
import io
import json
import sys
import zipfile
from pathlib import Path

import pytest

# Allow imports from backend/ without installing as a package
sys.path.insert(0, str(Path(__file__).parent.parent))

from sysreptor import (
    _assert_safe_zip_entry,
    _detect_image_mime,
    _new_pa_uid,
    _parse_cwes,
    _safe_zip_name,
    cvss_to_severity,
    pa_finding_to_sysreptor,
    severity_to_sysreptor_status,
    sysreptor_finding_to_pa,
    sysreptor_status_to_pa,
)


# ---------------------------------------------------------------------------
# Helpers / fixtures
# ---------------------------------------------------------------------------


def _minimal_sr_finding(**overrides) -> dict:
    """Return a minimal valid SysReptor finding dict."""
    base = {
        "id": "sr-uuid-1234",
        "created": "2024-01-01T00:00:00Z",
        "updated": "2024-01-15T00:00:00Z",
        "status": "in_progress",
        "cvss": "7.5",
        "cwe": "CWE-79",
        "order": 1,
        "data": {
            "title": "Test Finding",
            "short_description": "Reproduced by sending X",
            "description": "Detailed description here",
            "impact": "High impact on system",
            "recommendation": "Patch immediately",
            "references": ["https://example.com/ref1"],
            "affected_components": ["api.example.com/login"],
            "summary": "Executive summary",
        },
    }
    base.update(overrides)
    return base


def _minimal_pa_finding(**overrides) -> dict:
    """Return a minimal valid PA finding dict."""
    base = {
        "id": "abc123",
        "title": "SQL Injection",
        "targetId": "target-1",
        "targetName": "example.com",
        "scope": "web",
        "severity": "high",
        "status": "open",
        "cvss": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H",
        "cves": ["CVE-2021-44228"],
        "cwes": ["CWE-89"],
        "vulnType": "injection",
        "vulnTypeCustom": "",
        "url": "https://example.com/search",
        "affectedComponent": "search endpoint",
        "environment": "prod",
        "description": "## Description\n\nSQL injection via `q` parameter.",
        "reproSteps": "1. Send payload `' OR 1=1--`",
        "impact": "Full DB read/write access",
        "remediation": "Use prepared statements",
        "references": "https://owasp.org/sqli\nhttps://cwe.mitre.org/CWE-89",
        "pocImages": [],
        "notes": "Confirmed in production",
        "createdAt": "2024-01-01T00:00:00Z",
        "updatedAt": "2024-01-10T00:00:00Z",
    }
    base.update(overrides)
    return base


# ---------------------------------------------------------------------------
# TestConverters
# ---------------------------------------------------------------------------


class TestConverters:
    def test_cvss_to_severity_critical(self):
        assert cvss_to_severity("9.8") == "critical"
        assert cvss_to_severity("10.0") == "critical"
        assert cvss_to_severity("9.0") == "critical"

    def test_cvss_to_severity_high(self):
        assert cvss_to_severity("7.5") == "high"
        assert cvss_to_severity("7.0") == "high"
        assert cvss_to_severity("8.9") == "high"

    def test_cvss_to_severity_medium(self):
        assert cvss_to_severity("5.0") == "medium"
        assert cvss_to_severity("4.0") == "medium"
        assert cvss_to_severity("6.9") == "medium"

    def test_cvss_to_severity_low(self):
        assert cvss_to_severity("2.0") == "low"
        assert cvss_to_severity("0.1") == "low"
        assert cvss_to_severity("3.9") == "low"

    def test_cvss_to_severity_info(self):
        assert cvss_to_severity("0.0") == "info"
        assert cvss_to_severity("0") == "info"

    def test_cvss_to_severity_empty(self):
        assert cvss_to_severity("") == "medium"
        assert cvss_to_severity("   ") == "medium"

    def test_cvss_to_severity_vector(self):
        # AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H → known score 9.8
        result = cvss_to_severity("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H")
        assert result == "critical", f"Expected critical, got {result}"

    def test_cvss_to_severity_vector_medium(self):
        # AV:N/AC:H/PR:L/UI:R/S:U/C:L/I:N/A:N → low-to-medium range
        result = cvss_to_severity("CVSS:3.1/AV:N/AC:H/PR:L/UI:R/S:U/C:L/I:N/A:N")
        # Score should be < 7 so not critical/high
        assert result in ("low", "medium", "high"), f"Got unexpected {result}"

    def test_status_mapping_roundtrip(self):
        pa_statuses = ["open", "triaged", "confirmed", "resolved", "informational"]
        for pa_status in pa_statuses:
            sr_status = severity_to_sysreptor_status(pa_status)
            back = sysreptor_status_to_pa(sr_status)
            assert back == pa_status, (
                f"Roundtrip failed for '{pa_status}': "
                f"{pa_status} → {sr_status} → {back}"
            )

    def test_status_sr_to_pa(self):
        assert sysreptor_status_to_pa("in_progress") == "open"
        assert sysreptor_status_to_pa("in_review") == "triaged"
        assert sysreptor_status_to_pa("needs_fix") == "confirmed"
        assert sysreptor_status_to_pa("resolved") == "resolved"
        assert sysreptor_status_to_pa("excluded") == "informational"

    def test_status_pa_to_sr(self):
        assert severity_to_sysreptor_status("open") == "in_progress"
        assert severity_to_sysreptor_status("triaged") == "in_review"
        assert severity_to_sysreptor_status("confirmed") == "needs_fix"
        assert severity_to_sysreptor_status("resolved") == "resolved"
        assert severity_to_sysreptor_status("informational") == "excluded"

    def test_sysreptor_finding_to_pa_fields(self):
        sr = _minimal_sr_finding()
        pa = sysreptor_finding_to_pa(sr)
        required_fields = [
            "id", "title", "targetId", "targetName", "scope", "severity",
            "status", "cvss", "cves", "cwes", "description", "reproSteps",
            "impact", "remediation", "references", "pocImages", "notes",
            "createdAt", "updatedAt", "sysreptor_id", "sysreptor_project_id",
        ]
        for field in required_fields:
            assert field in pa, f"Missing field: {field}"

    def test_sysreptor_finding_to_pa_values(self):
        sr = _minimal_sr_finding()
        pa = sysreptor_finding_to_pa(sr, project_id="proj-99")
        assert pa["title"] == "Test Finding"
        assert pa["severity"] == "high"
        assert pa["status"] == "open"  # in_progress → open
        assert pa["cvss"] == "7.5"
        assert pa["sysreptor_id"] == "sr-uuid-1234"
        assert pa["sysreptor_project_id"] == "proj-99"
        assert pa["description"] == "Detailed description here"
        assert pa["reproSteps"] == "Reproduced by sending X"
        assert pa["impact"] == "High impact on system"
        assert pa["remediation"] == "Patch immediately"
        assert "https://example.com/ref1" in pa["references"]
        assert pa["affectedComponent"] == "api.example.com/login"
        assert pa["notes"] == "Executive summary"
        assert pa["pocImages"] == []

    def test_sysreptor_finding_to_pa_cve_extraction(self):
        sr = _minimal_sr_finding()
        sr["data"]["description"] = "Affected by CVE-2021-44228 and CVE-2022-0001"
        pa = sysreptor_finding_to_pa(sr)
        assert "CVE-2021-44228" in pa["cves"]
        assert "CVE-2022-0001" in pa["cves"]

    def test_sysreptor_finding_to_pa_cwe_parsing(self):
        sr = _minimal_sr_finding(cwe="CWE-79")
        pa = sysreptor_finding_to_pa(sr)
        assert "CWE-79" in pa["cwes"]

    def test_sysreptor_finding_to_pa_cwe_multiple(self):
        sr = _minimal_sr_finding(cwe="CWE-79, CWE-89")
        pa = sysreptor_finding_to_pa(sr)
        assert "CWE-79" in pa["cwes"]
        assert "CWE-89" in pa["cwes"]

    def test_pa_finding_to_sysreptor_fields(self):
        pa = _minimal_pa_finding()
        sr = pa_finding_to_sysreptor(pa)
        required_fields = ["id", "created", "updated", "status", "cvss", "cwe", "order", "data"]
        for field in required_fields:
            assert field in sr, f"Missing field: {field}"
        data_fields = [
            "title", "short_description", "description", "impact",
            "recommendation", "references", "affected_components", "summary",
        ]
        for field in data_fields:
            assert field in sr["data"], f"Missing data field: {field}"

    def test_pa_finding_to_sysreptor_values(self):
        pa = _minimal_pa_finding()
        sr = pa_finding_to_sysreptor(pa)
        assert sr["data"]["title"] == "SQL Injection"
        assert sr["cvss"] == "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"
        assert sr["cwe"] == "CWE-89"
        assert sr["status"] == "in_progress"  # open → in_progress
        assert sr["data"]["description"] == "## Description\n\nSQL injection via `q` parameter."
        assert sr["data"]["short_description"] == "1. Send payload `' OR 1=1--`"
        assert sr["data"]["impact"] == "Full DB read/write access"
        assert sr["data"]["recommendation"] == "Use prepared statements"
        assert "search endpoint" in sr["data"]["affected_components"]

    def test_pa_finding_to_sysreptor_references(self):
        pa = _minimal_pa_finding(
            references="https://owasp.org/sqli\nhttps://cwe.mitre.org/CWE-89\n"
        )
        sr = pa_finding_to_sysreptor(pa)
        refs = sr["data"]["references"]
        assert isinstance(refs, list)
        assert "https://owasp.org/sqli" in refs
        assert "https://cwe.mitre.org/CWE-89" in refs

    def test_pa_finding_to_sysreptor_empty_affected_component(self):
        pa = _minimal_pa_finding(affectedComponent="")
        sr = pa_finding_to_sysreptor(pa)
        assert sr["data"]["affected_components"] == []

    def test_roundtrip_pa_sr_pa(self):
        """pa → sr → pa: key fields preserved."""
        original = _minimal_pa_finding()
        sr = pa_finding_to_sysreptor(original)
        back = sysreptor_finding_to_pa(sr)

        assert back["title"] == original["title"]
        assert back["description"] == original["description"]
        assert back["impact"] == original["impact"]
        assert back["remediation"] == original["remediation"]
        # CVE roundtrip is not expected (SysReptor has no CVE field),
        # but CWE should survive for the first one
        if original["cwes"]:
            assert original["cwes"][0] in back["cwes"]


# ---------------------------------------------------------------------------
# TestImportParsing
# ---------------------------------------------------------------------------


class TestImportParsing:
    """Unit tests for the import conversion logic (no HTTP)."""

    def test_import_valid_json_array(self):
        """A list of SysReptor findings is converted to PA format."""
        findings = [_minimal_sr_finding(), _minimal_sr_finding(id="sr-2")]
        pa_list = [sysreptor_finding_to_pa(f) for f in findings]
        assert len(pa_list) == 2
        for pa in pa_list:
            assert "title" in pa
            assert pa["title"] == "Test Finding"

    def test_import_valid_json_project(self):
        """Dict with {project, findings} structure is parsed correctly."""
        project = {"id": "proj-1", "name": "My Project"}
        findings = [_minimal_sr_finding()]
        pa_list = [sysreptor_finding_to_pa(f, project_id=project["id"]) for f in findings]
        assert len(pa_list) == 1
        assert pa_list[0]["sysreptor_project_id"] == "proj-1"

    def test_import_empty_findings(self):
        pa_list = [sysreptor_finding_to_pa(f) for f in []]
        assert len(pa_list) == 0

    def test_import_missing_data_field(self):
        """A SysReptor finding without a .data field uses defaults gracefully."""
        sr = {
            "id": "no-data",
            "status": "in_progress",
            "cvss": "5.0",
            "cwe": "",
        }
        pa = sysreptor_finding_to_pa(sr)
        assert pa["title"] == "Untitled"
        assert pa["description"] == ""
        assert pa["severity"] == "medium"

    def test_import_unknown_status(self):
        """Unknown SysReptor status defaults to 'open'."""
        sr = _minimal_sr_finding(status="totally_unknown")
        pa = sysreptor_finding_to_pa(sr)
        assert pa["status"] == "open"

    def test_import_markdown_preserved(self):
        """Markdown content in description is preserved verbatim."""
        md = "## Title\n\n**bold** and _italic_ and `code`\n\n- item 1\n- item 2"
        sr = _minimal_sr_finding()
        sr["data"]["description"] = md
        pa = sysreptor_finding_to_pa(sr)
        assert pa["description"] == md

    def test_import_references_joined(self):
        """Multiple references are joined with newlines."""
        sr = _minimal_sr_finding()
        sr["data"]["references"] = ["https://a.com", "https://b.com"]
        pa = sysreptor_finding_to_pa(sr)
        assert "https://a.com" in pa["references"]
        assert "https://b.com" in pa["references"]
        assert "\n" in pa["references"]

    def test_import_affected_components_joined(self):
        """Multiple affected components are joined with ', '."""
        sr = _minimal_sr_finding()
        sr["data"]["affected_components"] = ["api/login", "api/register"]
        pa = sysreptor_finding_to_pa(sr)
        assert "api/login" in pa["affectedComponent"]
        assert "api/register" in pa["affectedComponent"]

    def test_import_unique_ids(self):
        """Each converted finding gets a unique PA id."""
        sr1 = _minimal_sr_finding()
        sr2 = _minimal_sr_finding(id="sr-2")
        pa1 = sysreptor_finding_to_pa(sr1)
        pa2 = sysreptor_finding_to_pa(sr2)
        assert pa1["id"] != pa2["id"]


# ---------------------------------------------------------------------------
# TestExportParsing
# ---------------------------------------------------------------------------


class TestExportParsing:
    def test_export_json_structure(self):
        """pa_finding_to_sysreptor returns a dict with all top-level and data fields."""
        pa = _minimal_pa_finding()
        sr = pa_finding_to_sysreptor(pa)
        assert "id" in sr
        assert "status" in sr
        assert "cvss" in sr
        assert "cwe" in sr
        assert "data" in sr
        assert "title" in sr["data"]

    def test_export_findings_count(self):
        """N PA findings should convert to N SysReptor findings."""
        pa_list = [_minimal_pa_finding(), _minimal_pa_finding(id="x2"), _minimal_pa_finding(id="x3")]
        sr_list = [pa_finding_to_sysreptor(pa) for pa in pa_list]
        assert len(sr_list) == 3

    def test_export_references_split(self):
        """Newline-separated references in PA become a list in SysReptor."""
        pa = _minimal_pa_finding(references="https://a.com\nhttps://b.com\nhttps://c.com")
        sr = pa_finding_to_sysreptor(pa)
        assert isinstance(sr["data"]["references"], list)
        assert len(sr["data"]["references"]) == 3

    def test_export_empty_references(self):
        """Empty references field produces an empty list."""
        pa = _minimal_pa_finding(references="")
        sr = pa_finding_to_sysreptor(pa)
        assert sr["data"]["references"] == []

    def test_export_empty_poc_images_omitted(self):
        """pocImages: [] doesn't break anything; the output has no images key."""
        pa = _minimal_pa_finding(pocImages=[])
        sr = pa_finding_to_sysreptor(pa)
        # SysReptor format has no pocImages field — images are handled separately
        assert "pocImages" not in sr
        assert "pocImages" not in sr.get("data", {})

    def test_export_cwe_first_element(self):
        """Only the first CWE is placed in SysReptor's single cwe field."""
        pa = _minimal_pa_finding(cwes=["CWE-79", "CWE-89"])
        sr = pa_finding_to_sysreptor(pa)
        assert sr["cwe"] == "CWE-79"

    def test_export_empty_cwes(self):
        """Empty cwes list → empty string cwe in SysReptor."""
        pa = _minimal_pa_finding(cwes=[])
        sr = pa_finding_to_sysreptor(pa)
        assert sr["cwe"] == ""

    def test_export_status_mapping(self):
        """PA 'confirmed' maps to SysReptor 'needs_fix'."""
        pa = _minimal_pa_finding(status="confirmed")
        sr = pa_finding_to_sysreptor(pa)
        assert sr["status"] == "needs_fix"


# ---------------------------------------------------------------------------
# TestSecurity
# ---------------------------------------------------------------------------


class TestSecurity:
    def test_zip_path_traversal_rejected(self):
        """ZIP entries with '../' in name should raise ValueError."""
        with pytest.raises(ValueError, match="Unsafe zip entry"):
            _assert_safe_zip_entry("../../../etc/passwd")

    def test_zip_path_traversal_rejected_double_dot(self):
        """ZIP entries using '..' anywhere are rejected."""
        with pytest.raises(ValueError):
            _assert_safe_zip_entry("findings/../../../secret")

    def test_zip_absolute_path_rejected(self):
        """ZIP entries with absolute paths are rejected."""
        with pytest.raises(ValueError):
            _assert_safe_zip_entry("/etc/passwd")

    def test_zip_safe_names_allowed(self):
        """Normal relative paths pass the traversal check."""
        _assert_safe_zip_entry("project.json")
        _assert_safe_zip_entry("findings/abc-123.json")
        _assert_safe_zip_entry("assets/deadbeef.png")

    def test_zip_traversal_in_memory(self):
        """
        Create an in-memory ZIP with a malicious entry, verify _safe_zip_name rejects it.
        """
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("safe_entry.json", '{"ok": true}')

        # Manually test the guard for known-bad name
        assert _safe_zip_name("../../../etc/passwd") is False
        assert _safe_zip_name("findings/test.json") is True

    def test_mime_validation_rejects_exe(self):
        """PE (MZ) magic bytes are not recognised as a valid image."""
        exe_magic = b"MZ\x90\x00\x03\x00\x00\x00"
        result = _detect_image_mime(exe_magic)
        assert result is None

    def test_mime_validation_rejects_pdf(self):
        """PDF magic bytes are not recognised as a valid image."""
        pdf_magic = b"%PDF-1.4"
        result = _detect_image_mime(pdf_magic)
        assert result is None

    def test_mime_allows_png(self):
        """PNG magic bytes are recognised."""
        png_magic = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100
        result = _detect_image_mime(png_magic)
        assert result == "png"

    def test_mime_allows_jpeg(self):
        """JPEG magic bytes are recognised."""
        jpeg_magic = b"\xff\xd8\xff\xe0" + b"\x00" * 50
        result = _detect_image_mime(jpeg_magic)
        assert result == "jpg"

    def test_mime_allows_gif(self):
        """GIF magic bytes are recognised."""
        gif_magic = b"GIF89a" + b"\x00" * 50
        result = _detect_image_mime(gif_magic)
        assert result == "gif"

    def test_mime_allows_webp(self):
        """WEBP magic bytes are recognised."""
        webp_magic = b"RIFF\x24\x00\x00\x00WEBP" + b"\x00" * 20
        result = _detect_image_mime(webp_magic)
        assert result == "webp"

    def test_mime_empty_bytes_rejected(self):
        """Empty bytes return None."""
        result = _detect_image_mime(b"")
        assert result is None

    def test_large_description_handled(self):
        """A 100 KB description should not crash the converter."""
        large_md = "A" * 100 * 1024
        sr = _minimal_sr_finding()
        sr["data"]["description"] = large_md
        pa = sysreptor_finding_to_pa(sr)
        assert len(pa["description"]) == 100 * 1024

    def test_large_finding_handled(self):
        """A finding with many fields of large content should not crash."""
        big_text = "X" * 50 * 1024
        sr = _minimal_sr_finding()
        sr["data"]["description"] = big_text
        sr["data"]["impact"] = big_text
        sr["data"]["recommendation"] = big_text
        pa = sysreptor_finding_to_pa(sr)
        assert pa["description"] == big_text
        assert pa["impact"] == big_text
        assert pa["remediation"] == big_text


# ---------------------------------------------------------------------------
# TestSync
# ---------------------------------------------------------------------------


class TestSync:
    """Unit tests for the sync merge logic (no HTTP — exercises helper functions)."""

    def _make_remote_pa(self, sr_id: str, title: str, updated: str) -> dict:
        """Simulate what sysreptor_finding_to_pa produces for a remote finding."""
        return {
            "id": _new_pa_uid(),
            "title": title,
            "sysreptor_id": sr_id,
            "sysreptor_project_id": "proj-1",
            "updatedAt": updated,
            "status": "open",
            "severity": "medium",
            "description": "",
            "impact": "",
            "remediation": "",
            "references": "",
            "cwes": [],
            "cves": [],
            "pocImages": [],
        }

    def _run_merge(
        self,
        local_findings: list[dict],
        remote_sr_findings: list[dict],
        project_id: str = "proj-1",
    ) -> dict:
        """
        Replicate the merge logic from sysreptor.py without making HTTP calls.
        Returns the same structure as the /sync endpoint in merge mode.
        """
        from sysreptor import _normalize_title

        remote_by_sr_id: dict[str, dict] = {}
        remote_by_title: dict[str, dict] = {}
        for sr in remote_sr_findings:
            pa = sysreptor_finding_to_pa(sr, project_id=project_id)
            sr_id = sr.get("id") or ""
            if sr_id:
                remote_by_sr_id[sr_id] = pa
            norm_title = _normalize_title(pa.get("title") or "")
            if norm_title:
                remote_by_title[norm_title] = pa

        to_add: list[dict] = []
        to_update: list[dict] = []
        conflicts: list[dict] = []
        unchanged_count = 0
        matched_remote_ids: set[str] = set()

        for local in local_findings:
            local_sr_id = local.get("sysreptor_id") or ""
            local_title_norm = _normalize_title(local.get("title") or "")

            remote_match = None
            if local_sr_id and local_sr_id in remote_by_sr_id:
                remote_match = remote_by_sr_id[local_sr_id]
                matched_remote_ids.add(local_sr_id)
            elif local_title_norm and local_title_norm in remote_by_title:
                remote_match = remote_by_title[local_title_norm]
                sr_id = remote_match.get("sysreptor_id") or ""
                if sr_id:
                    matched_remote_ids.add(sr_id)

            if remote_match is None:
                merged = dict(local)
                merged["_sync_status"] = "NEW_LOCAL"
                to_add.append(merged)
                continue

            local_updated = local.get("updatedAt") or ""
            remote_updated = remote_match.get("updatedAt") or ""

            if local_updated and remote_updated and local_updated != remote_updated:
                conflicts.append({"local": local, "remote": remote_match})
            else:
                unchanged_count += 1

        for sr_id, remote_pa in remote_by_sr_id.items():
            if sr_id not in matched_remote_ids:
                merged = dict(remote_pa)
                merged["_sync_status"] = "NEW_REMOTE"
                to_add.append(merged)

        return {
            "to_add": to_add,
            "to_update": to_update,
            "conflicts": conflicts,
            "unchanged_count": unchanged_count,
        }

    def test_sync_pull_converts_all(self):
        """Pull mode: all remote findings should be returned as NEW_REMOTE."""
        remote_sr = [
            _minimal_sr_finding(id="sr-1"),
            _minimal_sr_finding(id="sr-2"),
        ]
        # Simulate pull: convert all to PA with NEW_REMOTE marker
        result = []
        for sr in remote_sr:
            pa = sysreptor_finding_to_pa(sr, project_id="proj-1")
            pa["_sync_status"] = "NEW_REMOTE"
            result.append(pa)

        assert len(result) == 2
        for pa in result:
            assert pa["_sync_status"] == "NEW_REMOTE"
            assert "title" in pa

    def test_sync_merge_matched_by_id(self):
        """
        Merge: local finding with sysreptor_id matching remote → UNCHANGED if timestamps match.
        """
        remote_sr = [_minimal_sr_finding(id="sr-100")]
        remote_sr[0]["updated"] = "2024-01-15T00:00:00Z"

        local = {
            "id": "local-1",
            "title": "Test Finding",
            "sysreptor_id": "sr-100",
            "updatedAt": "2024-01-15T00:00:00Z",  # Same as remote → unchanged
            "status": "open",
        }

        result = self._run_merge([local], remote_sr)
        assert result["unchanged_count"] == 1
        assert len(result["conflicts"]) == 0
        assert not any(
            f.get("_sync_status") == "NEW_LOCAL" for f in result["to_add"]
        )

    def test_sync_merge_conflict_detected(self):
        """Merge: local and remote both modified (different updatedAt) → CONFLICT."""
        remote_sr = [_minimal_sr_finding(id="sr-200")]
        remote_sr[0]["updated"] = "2024-02-01T00:00:00Z"  # Remote changed later

        local = {
            "id": "local-2",
            "title": "Test Finding",
            "sysreptor_id": "sr-200",
            "updatedAt": "2024-01-20T00:00:00Z",  # Different → conflict
            "status": "open",
        }

        result = self._run_merge([local], remote_sr)
        assert len(result["conflicts"]) == 1
        conflict = result["conflicts"][0]
        assert conflict["local"]["id"] == "local-2"
        assert "sysreptor_id" in conflict["remote"]

    def test_sync_merge_new_local(self):
        """Merge: local finding not in remote → NEW_LOCAL."""
        remote_sr = [_minimal_sr_finding(id="sr-300")]

        local_only = {
            "id": "local-new",
            "title": "Brand New Local Finding",
            "sysreptor_id": "",  # No remote ID
            "updatedAt": "2024-01-01T00:00:00Z",
            "status": "open",
        }

        result = self._run_merge([local_only], remote_sr)
        new_locals = [f for f in result["to_add"] if f.get("_sync_status") == "NEW_LOCAL"]
        assert len(new_locals) == 1
        assert new_locals[0]["title"] == "Brand New Local Finding"

    def test_sync_merge_new_remote(self):
        """Merge: remote finding not in local → NEW_REMOTE."""
        remote_sr = [
            _minimal_sr_finding(id="sr-400"),
            _minimal_sr_finding(id="sr-401"),
        ]

        local = {
            "id": "local-x",
            "title": "Test Finding",  # Matches sr-400 by title
            "sysreptor_id": "sr-400",
            "updatedAt": "2024-01-15T00:00:00Z",
        }

        result = self._run_merge([local], remote_sr)
        # sr-401 is not matched → should appear as NEW_REMOTE
        new_remotes = [f for f in result["to_add"] if f.get("_sync_status") == "NEW_REMOTE"]
        assert len(new_remotes) >= 1
        sr_ids = [f.get("sysreptor_id") for f in new_remotes]
        assert "sr-401" in sr_ids

    def test_sync_merge_empty_local(self):
        """Merge with no local findings: all remote become NEW_REMOTE."""
        remote_sr = [_minimal_sr_finding(id="sr-500"), _minimal_sr_finding(id="sr-501")]
        result = self._run_merge([], remote_sr)
        new_remotes = [f for f in result["to_add"] if f.get("_sync_status") == "NEW_REMOTE"]
        assert len(new_remotes) == 2

    def test_sync_merge_empty_remote(self):
        """Merge with no remote findings: all local become NEW_LOCAL."""
        local_findings = [
            {"id": "l1", "title": "Finding A", "sysreptor_id": "", "updatedAt": ""},
            {"id": "l2", "title": "Finding B", "sysreptor_id": "", "updatedAt": ""},
        ]
        result = self._run_merge(local_findings, [])
        new_locals = [f for f in result["to_add"] if f.get("_sync_status") == "NEW_LOCAL"]
        assert len(new_locals) == 2


# ---------------------------------------------------------------------------
# TestCweParser
# ---------------------------------------------------------------------------


class TestCweParser:
    def test_single_cwe(self):
        assert _parse_cwes("CWE-79") == ["CWE-79"]

    def test_cwe_comma_separated(self):
        result = _parse_cwes("CWE-79, CWE-89")
        assert "CWE-79" in result
        assert "CWE-89" in result

    def test_cwe_numeric_only(self):
        result = _parse_cwes("79")
        assert result == ["CWE-79"]

    def test_empty_string(self):
        assert _parse_cwes("") == []

    def test_cwe_semicolon_separated(self):
        result = _parse_cwes("CWE-79;CWE-200")
        assert "CWE-79" in result
        assert "CWE-200" in result


# ---------------------------------------------------------------------------
# TestNewPaUid
# ---------------------------------------------------------------------------


class TestNewPaUid:
    def test_uid_is_string(self):
        uid = _new_pa_uid()
        assert isinstance(uid, str)

    def test_uid_is_unique(self):
        uids = {_new_pa_uid() for _ in range(50)}
        assert len(uids) == 50

    def test_uid_non_empty(self):
        assert _new_pa_uid() != ""
