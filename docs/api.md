# FastAPI REST API Reference

All backend endpoints are prefixed with `/api`. Interactive OpenAPI / Swagger documentation is available at `http://127.0.0.1:8000/docs`.

---

## 1. Beneficiaries (`/api/beneficiaries`)
- `POST /api/beneficiaries/`: Register a new beneficiary cardholder.
  - Body: `{ name, ration_card_number, phone_number, address, language_preference }`
  - Rejection: HTTP 400 if ration card number is already registered.
- `GET /api/beneficiaries/`: List registered beneficiaries with optional `search` query. PII is masked.
- `GET /api/beneficiaries/{id}`: Retrieve beneficiary profile by ID.
- `POST /api/beneficiaries/login`: Citizen sign-in.
  - Body: `{ ration_card_number, phone_number }`
  - Returns: `{ token, beneficiary }`
- `GET /api/beneficiaries/{id}/bookings`: Retrieve all bookings for beneficiary.
- `GET /api/beneficiaries/{id}/notifications`: Retrieve in-app notifications.

---

## 2. Ration Items (`/api/ration-items`)
- `POST /api/ration-items/`: Create a new ration commodity with initial stock.
- `GET /api/ration-items/`: List active items with physical, reserved, and available stock levels.
- `GET /api/ration-items/{id}`: Get item details.
- `PATCH /api/ration-items/{id}`: Update metadata (unit, low stock threshold, description).
- `PATCH /api/ration-items/{id}/stock`: Adjust physical inventory.
  - Body: `{ quantity_delta, reason, change_type }`
  - Automatically records a `StockMovement` audit record.
- `GET /api/ration-items/{id}/movements`: Retrieve stock movement history.

---

## 3. Slots & Crowd Management (`/api/slots`)
- `POST /api/slots/`: Create appointment collection slot.
  - Body: `{ collection_date, start_time, end_time, capacity, shop_id }`
- `GET /api/slots/`: List slots with optional `?date=YYYY-MM-DD` filter. Includes `remaining_capacity`.
- `GET /api/slots/{id}`: Get slot details.
- `PATCH /api/slots/{id}`: Safely update capacity or status. Rejects capacity reduction below confirmed bookings.

---

## 4. Bookings & Pickups (`/api/bookings`)
- `POST /api/bookings/`: Create booking with atomic stock reservation and slot capacity check.
  - Body: `{ beneficiary_id, slot_id, items: [{ ration_item_id, requested_quantity }] }`
  - Rejection: HTTP 400 with `SLOT_FULL` and genuine `alternative_slots` recommendations if slot is at capacity.
  - Returns: Booking object and single-use `pickup_otp`.
- `GET /api/bookings/`: Filter bookings by date, status, or search query.
- `GET /api/bookings/reference/{ref}`: Retrieve booking by reference number (e.g. `BK-20261027-CDCD`).
- `PATCH /api/bookings/{id}/preparation`: Update item preparation status (`PENDING` $\to$ `IN_PROGRESS` $\to$ `READY`).
- `PATCH /api/bookings/{id}/verify`: Verify beneficiary 6-digit pickup code before handover.
  - Body: `{ collection_otp }`
  - Enforces constant-time verification, 15-minute expiry, and 3-attempt limit.
- `PATCH /api/bookings/{id}/pickup`: Record physical handover.
  - Requires `VERIFIED` state.
  - Atomically deducts physical stock and releases reservation.
  - Records `DistributionTransaction`.
  - Dispatches "Ration Received" confirmation notification.
  - Idempotent: repeated calls do not double-deduct.
- `PATCH /api/bookings/{id}/cancel`: Cancel booking, release reserved stock, and restore slot capacity.

---

## 5. Administration & Staff (`/api/admins`)
- `POST /api/admins/`: Create staff or admin account with PBKDF2 hashed password.
- `GET /api/admins/`: List staff accounts.
- `POST /api/admins/login`: Authenticate staff with username and password.

---

## 6. AI Voice Assistant & Telephony (`/api/voice`)
- `GET /api/voice/config`: Query telephony gateway status, helpline number, and demo mode flags.
- `POST /api/voice/session`: Initialize a conversational session.
- `POST /api/voice/process`: Process spoken or text transcript in Tamil or English, extract intent, and invoke safe backend tools.
- `POST /api/voice/webhook/incoming`: Telephony webhook returning TwiML XML for incoming cellular calls.

---

## 7. Reports & Audit (`/api/reports`)
- `GET /api/reports/dashboard`: Aggregate KPI metrics (beneficiaries, bookings, pickups, stock totals).
- `GET /api/reports/audit-logs`: Tamper-evident audit log query.
- `GET /api/reports/export-csv`: Export distribution transactions to CSV with formula injection sanitization.
