@echo off
rem PartsScope Backend Runner (Windows)
rem Starts the Flask API server.

cd /d "%~dp0"

echo ========================================
echo  PartsScope - Backend (Flask API)
echo ========================================
echo.

rem Check for Python
where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found on PATH. Install Python 3.10+ and try again.
    pause
    exit /b 1
)

rem Check for virtual environment / installed deps
python -c "import flask" >nul 2>&1
if errorlevel 1 (
    echo [INFO] Installing Python dependencies from requirements.txt...
    python -m pip install -r requirements.txt
    if errorlevel 1 (
        echo [ERROR] Failed to install Python dependencies.
        pause
        exit /b 1
    )
)

rem Ensure data folder exists
if not exist "data" mkdir data

rem Initialize database (creates schema + seeds fictional demo data)
echo [INFO] Initializing database...
python backend/database.py

echo.
echo [INFO] Starting Flask backend on http://127.0.0.1:5000
echo [INFO] Operating mode is set in .env (default: demo)
echo [INFO] Press Ctrl+C to stop.
echo ========================================

set FLASK_APP=backend/app.py
set FLASK_ENV=development
python backend/app.py

pause
