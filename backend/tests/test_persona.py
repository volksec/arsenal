"""
Tests for backend/persona.py — fictional identity generator.
Run: pytest backend/tests/test_persona.py -v
"""
import re
import sys
import json
import pytest
from pathlib import Path

# Allow imports from backend/ without installing as a package
sys.path.insert(0, str(Path(__file__).parent.parent))

from persona import (
    generate_personas,
    SUPPORTED_COUNTRIES,
    _generate_cpf,
    _generate_rg,
)

# ── CPF validator ──────────────────────────────────────────────────────────

def _is_valid_cpf(cpf: str) -> bool:
    digits_str = re.sub(r"\D", "", cpf)
    if len(digits_str) != 11:
        return False
    if len(set(digits_str)) == 1:
        return False
    d = [int(c) for c in digits_str]
    s1 = sum(v * (10 - i) for i, v in enumerate(d[:9])) % 11
    c1 = 0 if s1 < 2 else 11 - s1
    s2 = sum(v * (11 - i) for i, v in enumerate(d[:9])) + c1 * 2
    c2 = 0 if (s2 % 11) < 2 else 11 - (s2 % 11)
    return d[9] == c1 and d[10] == c2


# ── _generate_cpf ──────────────────────────────────────────────────────────

class TestGenerateCPF:
    def test_format(self):
        cpf = _generate_cpf()
        assert re.match(r"^\d{3}\.\d{3}\.\d{3}-\d{2}$", cpf), f"Bad format: {cpf}"

    def test_valid_check_digits(self):
        for _ in range(30):
            assert _is_valid_cpf(_generate_cpf())

    def test_produces_different_values(self):
        values = {_generate_cpf() for _ in range(10)}
        assert len(values) > 1


# ── _generate_rg ──────────────────────────────────────────────────────────

class TestGenerateRG:
    def test_format(self):
        rg = _generate_rg()
        assert re.match(r"^\d{2}\.\d{3}\.\d{3}-[\dX]$", rg), f"Bad format: {rg}"

    def test_produces_different_values(self):
        values = {_generate_rg() for _ in range(10)}
        assert len(values) > 1


# ── generate_personas — BR ──────────────────────────────────────────────────

class TestGeneratePersonasBR:
    def test_returns_correct_quantity(self):
        result = generate_personas(country="BR", qty=5)
        assert len(result) == 5

    def test_each_has_required_fields(self):
        required = {"firstName", "lastName", "fullName", "email", "cpf", "rg",
                    "state", "city", "birthDate", "age", "password", "id"}
        for p in generate_personas(country="BR", qty=3):
            missing = required - set(p.keys())
            assert not missing, f"Missing fields: {missing}"

    def test_country_field(self):
        for p in generate_personas(country="BR", qty=3):
            assert p["country"] == "BR"

    def test_cpf_valid(self):
        for p in generate_personas(country="BR", qty=10):
            assert _is_valid_cpf(p["cpf"]), f"Invalid CPF: {p['cpf']}"

    def test_sex_filter_male(self):
        for p in generate_personas(country="BR", sex="M", qty=10):
            assert p["sex"] == "M"

    def test_sex_filter_female(self):
        for p in generate_personas(country="BR", sex="F", qty=10):
            assert p["sex"] == "F"

    def test_age_bounds(self):
        for p in generate_personas(country="BR", min_age=25, max_age=35, qty=20):
            assert 25 <= p["age"] <= 36  # allow 1-day rounding

    def test_unique_ids(self):
        personas = generate_personas(country="BR", qty=10)
        ids = [p["id"] for p in personas]
        assert len(set(ids)) == 10

    def test_json_serializable(self):
        personas = generate_personas(country="BR", qty=3)
        raw = json.dumps(personas)
        parsed = json.loads(raw)
        assert len(parsed) == 3


# ── generate_personas — International ──────────────────────────────────────

class TestGeneratePersonasIntl:
    @pytest.mark.parametrize("code", ["US", "GB", "DE", "FR", "JP", "AR", "MX"])
    def test_generates_for_country(self, code):
        personas = generate_personas(country=code, qty=2)
        assert len(personas) == 2
        for p in personas:
            assert p["country"] == code

    def test_intl_has_id_number(self):
        for p in generate_personas(country="US", qty=5):
            assert "idNumber" in p
            assert "idType" in p

    def test_intl_no_cpf(self):
        for p in generate_personas(country="US", qty=5):
            assert p["cpf"] == ""
            assert p["rg"] == ""

    def test_intl_email_present(self):
        for p in generate_personas(country="GB", qty=3):
            assert "@" in p["email"]


# ── generate_personas — Validation ─────────────────────────────────────────

class TestGeneratePersonasValidation:
    def test_clamps_qty_to_100(self):
        result = generate_personas(country="BR", qty=200)
        assert len(result) <= 100

    def test_clamps_min_age_to_16(self):
        for p in generate_personas(country="BR", min_age=5, qty=5):
            assert p["age"] >= 16

    def test_raises_on_unsupported_country(self):
        with pytest.raises((ValueError, KeyError)):
            generate_personas(country="ZZ", qty=1)

    def test_raises_when_min_age_exceeds_max_age(self):
        with pytest.raises(ValueError):
            generate_personas(country="BR", min_age=50, max_age=30, qty=1)

    def test_supported_countries_list_non_empty(self):
        assert len(SUPPORTED_COUNTRIES) >= 2
        assert "BR" in SUPPORTED_COUNTRIES
