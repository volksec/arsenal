#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
ok()   { echo -e "${GREEN}[OK]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC}  $*"; }
err()  { echo -e "${RED}[ERRO]${NC} $*"; exit 1; }

echo ""
echo " ================================================"
echo "  PentestArsenal — Instalação Inicial"
echo " ================================================"
echo ""

# ── Python ───────────────────────────────────────
command -v python3 &>/dev/null || err "Python3 não encontrado. Instale com: sudo apt install python3 python3-venv"
ok "$(python3 --version)"

# ── Node ─────────────────────────────────────────
command -v node &>/dev/null || err "Node.js não encontrado. Instale com: https://nodejs.org/"
ok "Node.js $(node --version)"

# ── Python venv + deps ────────────────────────────
echo "[1/4] Instalando dependências Python..."
[ ! -d "backend/.venv" ] && python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -q --upgrade pip
pip install -q -r backend/requirements.txt
ok "Dependências Python instaladas."

# ── Node deps + build ─────────────────────────────
echo "[2/4] Instalando dependências Node e compilando frontend..."
[ ! -d "node_modules" ] && npm install --silent
npm run build
ok "Frontend compilado."

# ── .env ──────────────────────────────────────────
echo "[3/4] Configurando ambiente..."
if [ ! -f "backend/.env" ]; then
    cat > backend/.env <<'EOF'
# PentestArsenal — edite conforme necessário
DATA_DIR=recon_data
HOST=0.0.0.0
PORT=5000
# ANTHROPIC_API_KEY=sua_chave_aqui
EOF
    ok "backend/.env criado com valores padrão."
else
    warn "backend/.env já existe, mantido."
fi
mkdir -p backend/recon_data

# ── Recon tools ───────────────────────────────────
echo "[4/4] Instalando ferramentas de recon..."
if command -v go &>/dev/null; then
    warn "Instalando ferramentas Go (pode demorar alguns minutos)..."
    go install -v github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest
    go install -v github.com/projectdiscovery/httpx/cmd/httpx@latest
    go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest
    go install -v github.com/projectdiscovery/dnsx/cmd/dnsx@latest
    go install -v github.com/ffuf/ffuf/v2@latest
    go install -v github.com/sensepost/gowitness@latest
    go install -v github.com/tomnomnom/assetfinder@latest
    ok "Ferramentas Go instaladas em $(go env GOPATH)/bin"
else
    warn "Go não encontrado — ferramentas de recon não instaladas."
    warn "Instale Go: https://go.dev/dl  e execute install.sh novamente."
fi

# apt tools (silently skip if no apt)
if command -v apt-get &>/dev/null; then
    sudo apt-get install -y -q nmap nikto 2>/dev/null && ok "nmap e nikto instalados." || warn "Falha ao instalar nmap/nikto via apt."
fi

echo ""
echo " ================================================"
echo "  Instalação concluída!"
echo "  Execute: ./start.sh para iniciar a aplicação."
echo " ================================================"
echo ""
