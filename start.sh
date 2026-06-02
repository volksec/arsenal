#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo " ================================================"
echo "  PentestArsenal  |  http://localhost:5000"
echo " ================================================"
echo ""

# ── Check Python ──────────────────────────────────
if ! command -v python3 &>/dev/null; then
    echo "[ERRO] Python3 não encontrado. Instale Python 3.9+"
    exit 1
fi
PYTHON=python3

# ── Build frontend if dist/ is missing ────────────
if [ ! -f "dist/index.html" ]; then
    echo "[1/3] Compilando frontend..."
    if ! command -v node &>/dev/null; then
        echo "[ERRO] Node.js não encontrado. Necessário para a primeira compilação."
        exit 1
    fi
    [ ! -d "node_modules" ] && npm install --silent
    npm run build
    echo "[1/3] Frontend compilado."
else
    echo "[1/3] Frontend já compilado (dist/)."
fi

# ── Setup backend venv ────────────────────────────
echo "[2/3] Verificando dependências Python..."
if [ ! -d "backend/.venv" ]; then
    echo "      Criando ambiente virtual..."
    $PYTHON -m venv backend/.venv
fi
source backend/.venv/bin/activate
pip install -q --upgrade pip
pip install -q -r backend/requirements.txt
echo "[2/3] Dependências OK."

# ── Create .env if missing ────────────────────────
if [ ! -f "backend/.env" ]; then
    echo "      Criando backend/.env com valores padrão..."
    cat > backend/.env <<'EOF'
# PentestArsenal — configuração gerada automaticamente
DATA_DIR=recon_data
HOST=0.0.0.0
PORT=5000
EOF
fi

# ── Ensure data dir ───────────────────────────────
mkdir -p backend/recon_data

# ── Open browser ──────────────────────────────────
(sleep 2 && (
    if command -v xdg-open &>/dev/null; then xdg-open http://localhost:5000
    elif command -v open &>/dev/null; then open http://localhost:5000
    fi
)) &

# ── Start backend ─────────────────────────────────
echo "[3/3] Iniciando servidor..."
echo ""
echo "  Acesse: http://localhost:5000"
echo "  Login:  admin / admin123"
echo "  Para parar: Ctrl+C"
echo ""

cd backend
.venv/bin/python main.py
