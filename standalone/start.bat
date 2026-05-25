@echo off
title PentestArsenal - Local Server
cd /d "%~dp0"

echo.
echo  ===============================================
echo   PentestArsenal - servidor local
echo  ===============================================
echo.
echo  Diretorio: %CD%
echo  URL:       http://127.0.0.1:8765
echo.

REM Try Python 3, then Python 2, then Node http-server
where python >nul 2>&1
if %ERRORLEVEL%==0 (
    echo  Iniciando com Python...
    start "" "http://127.0.0.1:8765"
    python -m http.server 8765
    goto :end
)

where py >nul 2>&1
if %ERRORLEVEL%==0 (
    echo  Iniciando com py launcher...
    start "" "http://127.0.0.1:8765"
    py -m http.server 8765
    goto :end
)

where node >nul 2>&1
if %ERRORLEVEL%==0 (
    echo  Iniciando com Node ^(npx serve^)...
    start "" "http://127.0.0.1:8765"
    npx --yes serve -l 8765 .
    goto :end
)

echo.
echo  Nenhum servidor disponivel. Instale Python 3 OU Node.js:
echo    Python:  https://www.python.org/downloads/
echo    Node:    https://nodejs.org/
echo.
pause

:end
