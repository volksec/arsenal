#!/usr/bin/env bash
# Quick launcher for the PentestArsenal backend.
# Run from the project root: bash backend/start.sh
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ── Python check ──────────────────────────────────────────────────────────────
if ! command -v python3 &>/dev/null; then
  echo "[!] python3 not found. Install Python 3.9+ first."
  exit 1
fi

PY=$(python3 -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
MAJOR=$(echo "$PY" | cut -d. -f1)
MINOR=$(echo "$PY" | cut -d. -f2)
if [ "$MAJOR" -lt 3 ] || ([ "$MAJOR" -eq 3 ] && [ "$MINOR" -lt 9 ]); then
  echo "[!] Python 3.9+ required (found $PY)"
  exit 1
fi

# ── Virtual env ───────────────────────────────────────────────────────────────
if [ ! -d ".venv" ]; then
  echo "[*] Creating virtual environment..."
  python3 -m venv .venv
fi

source .venv/bin/activate

# ── Install deps ──────────────────────────────────────────────────────────────
echo "[*] Installing Python dependencies..."
pip install -q --upgrade pip
pip install -q -r requirements.txt

# ── Create data dir ───────────────────────────────────────────────────────────
mkdir -p recon_data

# ── Launch ────────────────────────────────────────────────────────────────────
echo ""
echo "  ╔══════════════════════════════════╗"
echo "  ║     PentestArsenal Backend       ║"
echo "  ║  http://localhost:5000           ║"
echo "  ║  Default: admin / admin123       ║"
echo "  ╚══════════════════════════════════╝"
echo ""

exec python3 main.py "$@"
