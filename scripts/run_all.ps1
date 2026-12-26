# PowerShell Quick Launcher
Write-Host "===============================================================" -ForegroundColor Green
Write-Host "  Starting Smart Ration Management System (PowerShell)" -ForegroundColor Cyan
Write-Host "===============================================================" -ForegroundColor Green

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path (Split-Path -Parent $scriptDir) "backend"
$frontendDir = Join-Path (Split-Path -Parent $scriptDir) "frontend"

# Launch Backend in new window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "& { cd '$backendDir'; `$env:PYTHONIOENCODING='utf-8'; `$env:PYTHONPATH='.'; uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload }"

Start-Sleep -Seconds 2

# Launch Frontend in new window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "& { cd '$frontendDir'; npm run dev }"

Write-Host "Servers started!" -ForegroundColor Green
Write-Host "  Frontend: http://localhost:5173" -ForegroundColor Yellow
Write-Host "  Backend:  http://127.0.0.1:8000" -ForegroundColor Yellow
Write-Host "  API Docs: http://127.0.0.1:8000/docs" -ForegroundColor Yellow
