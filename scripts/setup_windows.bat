@echo off
title Smart Ration Management System - Windows First-Time Setup
echo ===============================================================
echo   AI-POWERED SMART RATION MANAGEMENT SYSTEM - WINDOWS SETUP
echo ===============================================================
echo.

cd /d "%~dp0.."

where python >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python is not installed or not on PATH. Install Python 3.10+.
    pause
    exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not on PATH. Install Node.js 18+.
    pause
    exit /b 1
)

echo [1/5] Preparing backend .env from template (never overwrites existing .env)...
if not exist "backend\.env" copy "backend\.env.example" "backend\.env" >nul
if not exist "frontend\.env" copy "frontend\.env.example" "frontend\.env" >nul

echo [2/5] Creating Python virtual environment in backend\.venv...
if not exist "backend\.venv\Scripts\python.exe" (
    python -m venv "backend\.venv"
)

echo [3/5] Installing backend dependencies...
"backend\.venv\Scripts\python.exe" -m pip install --upgrade pip
"backend\.venv\Scripts\pip.exe" install -r "backend\requirements.txt"
if errorlevel 1 (
    echo [ERROR] Backend dependency installation failed. Check internet connection.
    pause
    exit /b 1
)

echo [4/5] Installing frontend dependencies...
cd frontend
call npm install
if errorlevel 1 (
    echo [ERROR] Frontend dependency installation failed. Check internet connection.
    pause
    exit /b 1
)
cd ..

echo [5/5] Initializing local SQLite database schema (preserves existing data)...
cd backend
set PYTHONIOENCODING=utf-8
set PYTHONPATH=.
".venv\Scripts\python.exe" -c "from app.main import app; print('[OK] Database schema ready.')"
cd ..

echo.
echo Setup complete!
echo Optional next steps:
echo   - Seed clearly labeled synthetic demo data:  scripts\seed_demo_data.bat
echo   - Or create your own admin securely:       cd backend ^&^& .venv\Scripts\python.exe -m app.bootstrap_admin
echo   - Start the full app offline:              scripts\run_all.bat
echo.
pause
