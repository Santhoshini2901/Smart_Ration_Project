# Security, Privacy & Threat Model

## 1. Least-Privilege Role Model
Access is denied by default and enforced on the FastAPI backend via `app/core/permissions.py`:

| Role | Scope | Permitted Capabilities |
| :--- | :--- | :--- |
| **Beneficiary** | Own Record Only | View own profile, check public stock/slots, create/read/reschedule/cancel own bookings, regenerate own OTP, read own notifications. |
| **Shop Staff** | Assigned Shop Only | View shop queue, lookup booking by reference, verify single-use OTP, mark items prepared, record handover. Cannot view plain OTP or adjust stock. |
| **Shop Manager** | Assigned Shop Only | Staff duties + adjust stock, create/update shop slots, view masked shop beneficiaries, view/export shop reports. |
| **District Officer** | Jurisdiction / Read | Masked reports, slot occupancy, item distribution, inventory reconciliation, CSV export. |
| **System Admin** | System Operations | Manage accounts, shops, stock, slots, reports, and masked audit logs. Does NOT get unrestricted raw PII in list views. |
| **Auditor** | Read-Only | Read-only access to audit logs, stock movements, and reports. |
| **Developer** | Minimal | Public stock/slots and `/api/system/status` only — no default access to beneficiary records. |

---

## 2. Authentication & Session Security
- Staff passwords hashed with **PBKDF2-HMAC-SHA256** (120,000 iterations, random salt) and verified via `hmac.compare_digest`.
- Login lockout after 5 consecutive failed attempts (10-minute cooldown).
- Opaque random session tokens stored as **SHA-256 hashes** in `auth_sessions` with expiry and server-side revocation on logout.
- Public `POST /api/admins/` is blocked; only an authenticated `admin` can create staff accounts. For the very first admin, use:
  `python -m app.bootstrap_admin`

---

## 3. Booking-Specific Pickup Authorization
- Handover is **never** authorized from caller ID, phone number, or booking reference alone.
- Cryptographic 6-digit single-use OTP generated with `secrets.randbelow`.
- Stored only as SHA-256 hash; never logged or exposed in staff lookup endpoints.
- Enforces: 15-minute expiry, 3-attempt lockout, single-use (`pickup_otp_used`), constant-time compare.
- Handover is atomic and idempotent: repeated pickup requests never deduct stock twice.
- "Ration received" notifications are created strictly inside the handover commit transaction.

---

## 4. Privacy & Field Masking
- Ration cards masked as `****8931`, phone numbers as `******3210`, street addresses redacted in list endpoints.
- CSV exports sanitize leading formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`) to prevent spreadsheet formula injection.
- No secrets, passwords, tokens, OTPs, or full government IDs are logged.
- Official government ration APIs are **not** connected. Real integration requires formal authorization, legal/privacy review under applicable Indian laws, and approved credentials.

---

## 5. Threat Model Summary & Incident Response
| Threat | Control Implemented | Residual Risk / Next Step for Prod |
| :--- | :--- | :--- |
| IDOR / BOLA (reading another citizen's booking) | Ownership checks on every beneficiary/booking/notification route; automated tests. | Add penetration testing before public launch. |
| Staff cross-shop tampering | `assert_shop_scope` checks `principal.shop_id == target_shop_id`. | Configure separate DB roles in PostgreSQL. |
| Double deduction / overbooking race | Atomic DB transactions + `with_for_update()` on PostgreSQL + idempotency keys. | Run load tests against PostgreSQL (SQLite is for local demo only). |
| Brute-force OTP / password | 3-attempt OTP lockout + 5-attempt login lockout + audit logging. | Add IP-level rate limiter / WAF in front of reverse proxy. |
| Spoofed telephony webhook | HMAC-SHA1 (`X-Twilio-Signature`) / HMAC-SHA256 (`X-Exotel-Signature`) verification. | Enforce HTTPS/TLS termination and replay window. |
| Data leak via ZIP or Git | Root `.gitignore`; ZIP excludes `.env`, `*.db`, logs, caches. | Use a secret manager and rotate keys regularly. |

**Incident Response Outline:**
1. Revoke affected sessions by marking `auth_sessions.is_revoked = 1`.
2. Lock/deactivate compromised accounts (`is_active = 0`).
3. Rotate `SECRET_KEY`, telephony tokens, and DB passwords.
4. Preserve and inspect `audit_logs` and `stock_movements` (never overwrite or delete).
5. Notify affected stakeholders per applicable legal and organizational policy.

*Honest note: No software can guarantee zero leaks. Security here follows defense-in-depth, data minimization, least privilege, and tested controls.*
