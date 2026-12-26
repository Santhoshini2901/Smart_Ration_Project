# Deployment Guide

This guide covers deploying the extracted `smart_ration_system.zip` either **locally on Windows (offline demo)** or **with Docker / cloud hosting**.

---

## Option 1: Local Offline Deployment (Windows — No Docker Needed)
1. Extract `smart_ration_system.zip`.
2. Double-click `scripts\setup_windows.bat` (one-time install; needs internet to download packages).
3. Double-click `scripts\seed_demo_data.bat` (optional synthetic demo records) OR create your own admin:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m app.bootstrap_admin
   ```
4. Double-click `scripts\run_all.bat`.
   - Frontend: `http://localhost:5173`
   - Backend API: `http://127.0.0.1:8000`
   - Swagger Docs: `http://127.0.0.1:8000/docs`

---

## Option 2: Docker Compose Deployment (Linux / Windows / VPS)
1. Extract `smart_ration_system.zip` and enter `smart_ration_system/`.
2. Create `backend/.env` from `backend/.env.example`:
   - Set a strong random `SECRET_KEY`.
   - Set `OFFLINE_DEMO_MODE=False`.
   - For PostgreSQL, also add `psycopg[binary]` to `backend/requirements.txt` and set:
     ```ini
     DATABASE_URL="postgresql+psycopg://postgres:YOUR_STRONG_PASSWORD@db:5432/smart_ration"
     ```
   - Set `POSTGRES_PASSWORD` in your environment before launching.
3. Build and start:
   ```bash
   docker compose up --build -d
   ```
4. Create the first administrator account securely:
   ```bash
   docker compose exec backend python -m app.bootstrap_admin
   ```
5. Access:
   - Web Portal (Nginx + SPA + `/api/` proxy): `http://localhost:8080`
   - Backend API direct: `http://localhost:8000`
   - API Docs: `http://localhost:8000/docs`

> **Important for Production:**
> - Put HTTPS/TLS in front (e.g., Caddy, Nginx + Certbot, Cloudflare, or managed cloud load balancer).
> - Never use the synthetic demo passwords (`Admin@123`, `Staff@123`, etc.) in production.
> - Update `CORS_ORIGINS` to your exact production domain.
> - Configure `TELEPHONY_*` and `SMS_*` only after purchasing a verified provider account and setting a public HTTPS webhook URL.
