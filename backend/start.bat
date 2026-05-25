@echo off
REM Quick launcher for the PentestArsenal backend on Windows.
REM Run from the project root: backend\start.bat

cd /d "%~dp0"

where python >nul 2>&1 || (
    echo [!] Python not found. Install Python 3.9+ and add it to PATH.
    pause & exit /b 1
)

if not exist ".venv" (
    echo [*] Creating virtual environment...
    python -m venv .venv
)

call .venv\Scripts\activate.bat

echo [*] Installing Python dependencies...
pip install -q --upgrade pip
pip install -q -r requirements.txt

if not exist "recon_data" mkdir recon_data

echo.
echo   PentestArsenal Backend
echo   http://localhost:5000
echo   Default: admin / admin123
echo.

python main.py %*
