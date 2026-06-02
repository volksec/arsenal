@echo off
setlocal EnableDelayedExpansion
title PentestArsenal — Instalacao

cd /d "%~dp0"

echo.
echo  ================================================
echo   PentestArsenal — Instalacao Inicial
echo  ================================================
echo.

REM ── Python ───────────────────────────────────────
where python >nul 2>&1 || (
    echo [!] Python nao encontrado.
    echo     Instalando via winget...
    winget install --id Python.Python.3.12 --silent --accept-package-agreements --accept-source-agreements
    echo     Reinicie o terminal apos a instalacao do Python e execute install.bat novamente.
    pause & exit /b 1
)
for /f "tokens=*" %%i in ('python --version 2^>^&1') do echo [OK] %%i

REM ── Node.js ───────────────────────────────────────
where node >nul 2>&1 || (
    echo [!] Node.js nao encontrado.
    echo     Instalando via winget...
    winget install --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    echo     Reinicie o terminal apos a instalacao do Node.js e execute install.bat novamente.
    pause & exit /b 1
)
for /f "tokens=*" %%i in ('node --version 2^>^&1') do echo [OK] Node.js %%i

REM ── Python venv + deps ────────────────────────────
echo.
echo [1/4] Instalando dependencias Python...
if not exist "backend\.venv" (
    python -m venv backend\.venv
)
call backend\.venv\Scripts\activate.bat
pip install -q --upgrade pip
pip install -q -r backend\requirements.txt
echo [1/4] Dependencias Python instaladas.

REM ── Node deps + build ─────────────────────────────
echo [2/4] Instalando dependencias Node e compilando frontend...
if not exist "node_modules" call npm install --silent
call npm run build
echo [2/4] Frontend compilado.

REM ── .env ──────────────────────────────────────────
echo [3/4] Configurando ambiente...
if not exist "backend\.env" (
    (
        echo # PentestArsenal — edite conforme necessario
        echo DATA_DIR=recon_data
        echo HOST=0.0.0.0
        echo PORT=5000
        echo # ANTHROPIC_API_KEY=sua_chave_aqui
    ) > backend\.env
    echo       backend\.env criado com valores padrao.
) else (
    echo       backend\.env ja existe, mantido.
)
if not exist "backend\recon_data" mkdir backend\recon_data

REM ── Recon tools (Go) ──────────────────────────────
echo [4/4] Verificando ferramentas de recon...
where go >nul 2>&1
if %ERRORLEVEL%==0 (
    echo       Instalando ferramentas via Go ^(isso pode demorar alguns minutos^)...
    set GOPATH=%USERPROFILE%\go
    set PATH=%PATH%;%USERPROFILE%\go\bin
    go install -v github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest 2>nul
    go install -v github.com/projectdiscovery/httpx/cmd/httpx@latest 2>nul
    go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest 2>nul
    go install -v github.com/projectdiscovery/dnsx/cmd/dnsx@latest 2>nul
    go install -v github.com/ffuf/ffuf/v2@latest 2>nul
    go install -v github.com/sensepost/gowitness@latest 2>nul
    go install -v github.com/tomnomnom/assetfinder@latest 2>nul
    echo       Ferramentas Go instaladas em %USERPROFILE%\go\bin
    echo       Adicione %USERPROFILE%\go\bin ao PATH do sistema para uso no recon.
) else (
    echo       Go nao encontrado — ferramentas de recon nao instaladas.
    echo       Execute: winget install GoLang.Go
    echo       Depois execute install.bat novamente para instalar as ferramentas.
)
echo [4/4] Configuracao concluida.

echo.
echo  ================================================
echo   Instalacao concluida!
echo   Execute start.bat para iniciar a aplicacao.
echo  ================================================
echo.
pause
