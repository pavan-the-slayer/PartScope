@echo off
rem PartsScope Frontend Runner (Windows)
rem Starts the Vite + React dev server.

cd /d "%~dp0\frontend"

echo ========================================
echo  PartsScope - Frontend (React + Vite)
echo ========================================
echo.

rem Check for Node.js
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found on PATH. Install Node.js 18+ and try again.
    pause
    exit /b 1
)

rem Install dependencies if node_modules missing
if not exist "node_modules" (
    echo [INFO] Installing frontend dependencies...
    npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install frontend dependencies.
        pause
        exit /b 1
    )
)

echo.
echo [INFO] Starting frontend dev server on http://localhost:5173
echo [INFO] Make sure the backend is running (run run-backend.bat first).
echo [INFO] Press Ctrl+C to stop.
echo ========================================

npm run dev

pause
