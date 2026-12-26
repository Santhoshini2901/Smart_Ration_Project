@echo off
title Smart Ration - Seed Synthetic Demo Data
echo ===============================================================
echo   Seeding Opt-In Synthetic Demo Data (Safe & Idempotent)
echo   Note: Existing records are preserved; NOT official gov data.
echo ===============================================================
set PYTHONIOENCODING=utf-8
set PYTHONPATH=.
cd /d "%~dp0..\backend"

set PYEXE=python
if exist ".venv\Scripts\python.exe" set PYEXE=.venv\Scripts\python.exe

"%PYEXE%" -m app.seed
pause
