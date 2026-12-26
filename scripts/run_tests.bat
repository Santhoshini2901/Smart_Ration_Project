@echo off
title Smart Ration Management System - Automated Tests
echo ===============================================================
echo   Running Backend Automated Tests & Isolated E2E Verification
echo ===============================================================
set PYTHONIOENCODING=utf-8
set PYTHONPATH=.
cd /d "%~dp0..\backend"

set PYEXE=python
if exist ".venv\Scripts\python.exe" set PYEXE=.venv\Scripts\python.exe

echo.
echo [1/2] Running Pytest Suite...
"%PYEXE%" -m pytest tests/test_backend.py -v

echo.
echo [2/2] Running Isolated E2E Flow Verification...
"%PYEXE%" -u tests/verify_flow.py

pause
