@echo off
title Smart Ration Management System - FastAPI Backend
echo ===============================================================
echo   Starting Smart Ration Backend Server (FastAPI + Uvicorn)
echo   Backend API:          http://127.0.0.1:8000
echo   Interactive API Docs: http://127.0.0.1:8000/docs
echo ===============================================================
set PYTHONIOENCODING=utf-8
set PYTHONPATH=.
cd /d "%~dp0..\backend"

if not exist ".env" copy ".env.example" ".env" >nul

set PYEXE=python
if exist ".venv\Scripts\python.exe" set PYEXE=.venv\Scripts\python.exe

"%PYEXE%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
pause
