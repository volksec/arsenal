@echo off
setlocal EnableDelayedExpansion
title PentestArsenal

cd /d "%~dp0"

echo.
echo  ================================================
echo   PentestArsenal  ^|  http://localhost:5000
echo  ================================================
echo.

REM ── Check Python ──────────────────────────────────
where python >nul 2>&1 || (
    echo [ERRO] Python nao encontrado. Instale Python 3.9+ e adicione ao PATH.
    echo        https://www.python.org/downloads/
    pause & exit /b 1
)

REM ── Build frontend if dist/ is missing or outdated ─
if not exist "dist\index.html" (
    echo [1/3] Compilando frontend...
    where node >nul 2>&1 || (
        echo [ERRO] Node.js nao encontrado. Instale o Node.js para a primeira compilacao.
        echo        https://nodejs.org/
        pause & exit /b 1
    )
    if not exist "node_modules" (
        echo       Instalando dependencias Node...
        call npm install --silent
    )
    call npm run build
    if errorlevel 1 (
        echo [ERRO] Falha ao compilar o frontend.
        pause & exit /b 1
    )
    echo [1/3] Frontend compilado com sucesso.
) else (
    echo [1/3] Frontend ja compilado ^(dist/^).
)

REM ── Setup backend venv ────────────────────────────
echo [2/3] Verificando dependencias Python...
if not exist "backend\.venv" (
    echo       Criando ambiente virtual...
    python -m venv backend\.venv
)
call backend\.venv\Scripts\activate.bat
pip install -q --upgrade pip
pip install -q -r backend\requirements.txt
echo [2/3] Dependencias OK.

REM ── Create .env if missing ────────────────────────
if not exist "backend\.env" (
    echo       Criando backend\.env com valores padrao...
    (
        echo # PentestArsenal — configuracao gerada automaticamente
        echo DATA_DIR=recon_data
        echo HOST=0.0.0.0
        echo PORT=5000
    ) > backend\.env
)

REM ── Ensure data dir ───────────────────────────────
if not exist "backend\recon_data" mkdir backend\recon_data

REM ── Start backend ─────────────────────────────────
echo [3/3] Iniciando servidor...
echo.
echo  Acesse: http://localhost:5000
echo  Login:  admin / admin123
echo  Para parar: feche esta janela
echo.
start "" "http://localhost:5000"

cd backend
call .venv\Scripts\python.exe main.py
