# Windows Setup & Offline Running Guide

This guide provides beginner-friendly instructions for running the complete **AI-Powered Smart Ration Management System** locally on a Windows laptop using VS Code or PowerShell.

---

## 1. Prerequisites
Verify that Python and Node.js are installed on your Windows machine:
```powershell
python --version   # Python 3.10+ recommended (Tested on 3.13)
node --version     # Node.js 18+ recommended (Tested on 24)
npm --version      # npm 9+
```

---

## 2. Quick One-Click Launch (Windows)
Inside the project root directory `smart_ration_system\`:
1. Double-click `scripts\run_all.bat`.
2. This opens two separate terminal windows:
   - **Terminal 1**: Starts the FastAPI backend at `http://127.0.0.1:8000` (auto-initializes demo database if needed).
   - **Terminal 2**: Starts the Vite React frontend at `http://localhost:5173`.
3. Open your browser and navigate to:
   - **Web Application**: [http://localhost:5173](http://localhost:5173)
   - **API Documentation**: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

---

## 3. Manual Step-by-Step Setup (PowerShell / VS Code)

### Step 3.1: Setup the Backend
Open a PowerShell terminal (Terminal 1):
```powershell
# 1. Navigate to backend directory
cd C:\Users\Asus\.gemini\antigravity\scratch\smart_ration_system\backend

# 2. Install dependencies (Requires internet on first install)
pip install -r requirements.txt

# 3. Seed demo data (Runs 100% offline using SQLite)
$env:PYTHONPATH="."
$env:PYTHONIOENCODING="utf-8"
python -m app.seed

# 4. Start the FastAPI backend
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Step 3.2: Setup the Frontend
Open a second PowerShell terminal (Terminal 2):
```powershell
# 1. Navigate to frontend directory
cd C:\Users\Asus\.gemini\antigravity\scratch\smart_ration_system\frontend

# 2. Install dependencies (Requires internet on first install)
npm install

# 3. Start the development server
npm run dev
```

---

## 4. Pre-Seeded Demo Accounts for Easy Testing
You can test any role immediately with the 1-click switcher in the top navigation bar or with these credentials:

| Role | Username / Card | Password / Phone | Purpose |
| :--- | :--- | :--- | :--- |
| **Citizen (Tamil)** | `TN04-2024-8931` | `9876543210` | Test citizen booking & collection pass in Tamil |
| **Citizen (English)** | `TN04-2024-4412` | `9876543211` | Test citizen booking & collection pass in English |
| **Shop Staff** | `staff1` | `Staff@123` | Pickup verification desk & preparation queue |
| **Admin Officer** | `admin` | `Admin@123` | Full dashboard, stock adjustments, crowd management |

---

## 5. Running Automated Tests
To run the automated test suite:
```powershell
cd C:\Users\Asus\.gemini\antigravity\scratch\smart_ration_system\backend
$env:PYTHONPATH="."
$env:PYTHONIOENCODING="utf-8"

# Run Pytest suite
pytest tests/test_backend.py -v

# Run 15-step End-to-End Workflow Verification
python -u tests/verify_flow.py
```

---

## 6. Troubleshooting
- **UnicodeEncodeError in Windows Terminal**:
  Set `$env:PYTHONIOENCODING="utf-8"` in PowerShell before executing Python scripts containing Tamil characters.
- **Port 8000 or 5173 Already in Use**:
  Find the process occupying the port:
  ```powershell
  Get-Process -Id (Get-NetTCPConnection -LocalPort 8000).OwningProcess
  ```
  Terminate it or change the port in `backend/.env` or `frontend/vite.config.ts`.
- **PowerShell Execution Policy Error**:
  Run PowerShell as Administrator and execute:
  ```powershell
  Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
  ```
