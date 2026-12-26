# AI-Powered Smart Ration Management System

An accessible, Tamil/English smart ration appointment and distribution platform built with **FastAPI**, **SQLAlchemy**, **React 19**, **TypeScript**, **Vite**, and **Tailwind CSS**.

> **Honest Status Notice:**
> - **Works offline locally on Windows** (after one-time dependency installation): website, FastAPI backend, SQLite database, bookings, stock reservation, OTP pickup verification, in-app notifications, audit logs, reports, CSV export, and Tamil/English voice simulator.
> - **NOT connected / requires external setup:** live cellular telephone number (Twilio/Exotel + public HTTPS webhook), real SMS delivery, cloud AI/LLM speech APIs, and official government ration databases.

---

## Key Features
1. **Bilingual Citizen Portal (Tamil & English)** — Mobile-first responsive navigation with plain-language workflows for stock availability, 3-step booking, booking confirmation/pass printing, history, OTP regeneration, cancellation, notifications, and help/privacy.
2. **Shared Backend & Database** — Web portal and voice assistant use the exact same FastAPI service layer and authoritative database (SQLite default for offline demo; PostgreSQL supported for production).
3. **Strict Least-Privilege Auth & Privacy** — Server-side hashed bearer sessions (`auth_sessions`), PBKDF2-SHA256 password hashing with login lockout, IDOR protection between beneficiaries, shop-scope enforcement for staff/managers, PII field masking, and admin-only account creation.
4. **Atomic Booking & Stock Reservation** — Prevents overbooking and negative stock. Full slots return genuine alternative time slots. Supports idempotency keys, rescheduling, and cancellation release.
5. **Booking-Specific Secure Pickup** — Cryptographic 6-digit single-use pickup OTP (SHA-256 hashed, 15-min expiry, 3-attempt lockout). Handover is blocked until verified, supports recording actual delivered quantities, is idempotent, and dispatches the **"Ration received"** confirmation notification **only after handover commits**.
6. **AI Voice Simulator + Telephony Webhook Adapter** — Working Tamil/English simulator requiring identity verification and explicit confirmation before booking (never falls back to another beneficiary). Includes Twilio/Exotel webhook routes (`/api/voice/webhook/incoming`, `/language`, `/gather`) with HMAC signature verification.
7. **Admin & Staff Desks** — Overview KPIs, pickup verification desk, preparation queue, inventory & adjustment modal, slot/crowd capacity management, masked beneficiary directory, reports & inventory reconciliation, tamper-evident audit logs, CSV export (formula-injection protected), and honest system integration status.

---

## Windows Quick Start (Beginner-Friendly)

### Option A: One-Click Scripts
1. **First time only** (requires internet to download packages): double-click `scripts\setup_windows.bat`.
2. **Optional synthetic demo data**: double-click `scripts\seed_demo_data.bat`.
3. **Start the app offline**: double-click `scripts\run_all.bat`.
   - Web Portal: `http://localhost:5173`
   - FastAPI Backend: `http://127.0.0.1:8000`
   - Swagger API Docs: `http://127.0.0.1:8000/docs`
4. **Run tests**: double-click `scripts\run_tests.bat`.

### Option B: Manual PowerShell Commands

**Terminal 1 — Backend (`smart_ration_system\backend`)**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env
$env:PYTHONPATH="."
$env:PYTHONIOENCODING="utf-8"

# Option 1: Load synthetic demo data (local testing only)
.\.venv\Scripts\python.exe -m app.seed

# Option 2: Create your own first administrator securely (recommended for non-demo use)
.\.venv\Scripts\python.exe -m app.bootstrap_admin

# Start FastAPI
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 — Frontend (`smart_ration_system\frontend`)**
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

---

## Synthetic Demo Accounts (Created ONLY when you run `app.seed`)
| Role | Identifier | Secret | Scope |
| :--- | :--- | :--- | :--- |
| Citizen (Tamil) | `TN04-2024-8931` | `9876543210` | Own bookings/OTP/notifications |
| Citizen (English) | `TN04-2024-4412` | `9876543211` | Own bookings/OTP/notifications |
| Shop #042 Staff | `staff1` | `Staff@123` | Shop #042 preparation & pickup desk |
| Shop #042 Manager | `manager1` | `Manager@123` | Shop #042 stock, slots & reports |
| System Admin | `admin` | `Admin@123` | Operations, accounts, reports, audit |
| Auditor | `auditor1` | `Auditor@123` | Read-only audit logs & reports |

> These are **synthetic local demo accounts only**. Never use them in production.

---

## Documentation
- [Architecture](docs/architecture.md)
- [Database Schema](docs/database.md)
- [REST API Reference](docs/api.md)
- [Voice & Telephony Integration](docs/voice-integration.md)
- [Security, Privacy & Threat Model](docs/security.md)
- [Windows Setup Guide](docs/setup-guide.md)
