# System Architecture & Technical Design

## 1. Overview
The **AI-Powered Smart Ration Management System** is a unified, full-stack platform built for the Public Distribution System (PDS). It bridges two vital access channels:
1. **Web Portal**: A responsive, bilingual (Tamil & English) accessible portal for beneficiaries, staff, and administrators.
2. **AI Voice Telephone Helpline**: A telephony gateway and interactive conversational assistant allowing citizens with basic feature phones or limited digital literacy to access live stock and book appointment slots by speaking in Tamil or English.

Both channels share the **same authoritative database**, inventory state, slot capacity limits, and security enforcement layer.

```mermaid
flowchart TD
    subgraph Beneficiary Access Channels
        A1["Citizen Web / Mobile Portal\n(Tamil / English React 19 + Vite)"]
        A2["Configured Service Phone Number\n(Optional — Twilio / Exotel)"]
    end

    subgraph Telephony & Speech Gateway
        B1["Telephony Provider\n(Twilio / Exotel Webhook / Local Simulator)"]
        B2["Speech-to-Text & Intent Engine\n(Tamil / English NLP & Slot Filler)"]
    end

    subgraph Central FastAPI Backend
        C1["FastAPI Application Core (/api)"]
        C2["Authentication & Least-Privilege RBAC"]
        C3["Inventory & Atomic Reservation Service"]
        C4["Crowd & Slot Management Service"]
        C5["Pickup OTP & Verification Engine"]
        C6["Transactional Notification Outbox"]
    end

    subgraph Authoritative Storage Layer
        D1[("PostgreSQL / SQLite Storage Engine")]
        D2[("Tamper-Evident Security Audit Logs")]
    end

    subgraph Shop Operations Desk
        E1["Staff Verification & Handover Desk"]
        E2["Admin Inventory & Crowd Control"]
    end

    A1 --> C1
    A2 --> B1 --> B2 --> C1
    E1 --> C1
    E2 --> C1

    C1 --> C2
    C1 --> C3
    C1 --> C4
    C1 --> C5
    C1 --> C6

    C3 --> D1
    C4 --> D1
    C5 --> D1
    C6 --> D1
    C2 --> D2
```

---

## 2. Dual Access Workflow & Single Source of Truth
- **Single Database Rule**: No separate mock backend or duplicated stock counters exist. A reservation made via the telephone assistant immediately decreases the available stock visible on the web portal.
- **Stock Reservation Invariant**:
  $$\text{Available Stock} = \text{Total Physical Stock} - \text{Reserved Stock}$$
- **Atomic Operations**:
  - Confirmed bookings atomically increment slot occupancy and add to item reservation.
  - Cancellations restore slot capacity and release reservations.
  - Physical collection deducts physical stock exactly once and releases the reservation.

---

## 3. Technology Stack
- **Backend**: Python 3.13, FastAPI 0.162, SQLAlchemy 2.1 (ORM), Pydantic 2.14, Uvicorn 0.54, Pytest 9.1.
- **Database**: Dual profile support — **SQLite** for zero-setup offline Windows execution, **PostgreSQL** for multi-user production deployments.
- **Frontend**: React 19, TypeScript 5.7, Vite 6.2, Tailwind CSS 3.4, Lucide React icons, Native Web Speech API integration.
- **Security**: PBKDF2-HMAC-SHA256 password hashing (100,000 iterations), SHA-256 OTP secret hashing, constant-time `hmac.compare_digest` validation, least-privilege role scoping, CSV formula injection neutralization.
