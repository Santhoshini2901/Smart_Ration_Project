@echo off
title Smart Ration Management System - Quick Launcher
echo ===============================================================
echo   AI-POWERED SMART RATION MANAGEMENT SYSTEM
echo   Launching Backend and Frontend in separate windows...
echo ===============================================================

start "Smart Ration - Backend (Port 8000)" cmd /c "%~dp0run_backend.bat"
timeout /t 3 /nobreak >nul
start "Smart Ration - Frontend (Port 5173)" cmd /c "%~dp0run_frontend.bat"

echo.
echo Application launched!
echo - Web Application:   http://localhost:5173
echo - FastAPI Backend:    http://127.0.0.1:8000
echo - API Documentation:  http://127.0.0.1:8000/docs
echo.
pause
