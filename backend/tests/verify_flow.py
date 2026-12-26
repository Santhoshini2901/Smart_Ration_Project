"""
End-to-End Workflow Verification Script.
Runs against an ISOLATED temporary SQLite database by default so your main demo/dev database is NEVER modified.
"""
import os
import sys
import tempfile
from datetime import date

if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from starlette.requests import Request

from app.core.permissions import Principal
from app.core.security import hash_password
from app.database import Base
from app.models import AdminUser, Beneficiary, RationItem, Shop, Slot
from app.routers import beneficiaries, bookings, ration_items, reports, slots, system, voice
from app.schemas import (
    BeneficiaryCreate,
    BeneficiaryLoginRequest,
    BookingCreate,
    BookingItemRequest,
    BookingPickupRequest,
    BookingVerifyRequest,
    PreparationStatusUpdate,
    RationItemCreate,
    SlotCreate,
    VoiceProcessRequest,
    VoiceSessionInit,
    VoiceVerifyRequest,
)


def _req(path: str) -> Request:
    return Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": path,
            "raw_path": path.encode("utf-8"),
            "query_string": b"",
            "headers": [],
            "client": ("127.0.0.1", 10000),
        }
    )


def run_e2e_verification() -> None:
    print("======================================================================")
    print("  SMART RATION MANAGEMENT SYSTEM - ISOLATED E2E WORKFLOW VERIFICATION")
    print("======================================================================")

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "e2e_test.db")
        engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
        SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()

        try:
            shop = Shop(name="Demo Shop #042", code="FPS-042", address="Anna Nagar, Chennai")
            db.add(shop)
            db.flush()
            admin = AdminUser(
                username="admin", email="a@test.local", full_name="Admin",
                role="admin", shop_id=None, password_hash=hash_password("Admin@123"),
            )
            staff = AdminUser(
                username="staff1", email="s@test.local", full_name="Staff",
                role="staff", shop_id=shop.id, password_hash=hash_password("Staff@123"),
            )
            db.add_all([admin, staff])
            db.commit()

            p_admin = Principal("staff", admin.id, "admin", admin.full_name, None)
            p_staff = Principal("staff", staff.id, "staff", staff.full_name, shop.id)

            # 1. System status (honest offline flags)
            st = system.get_system_status(db)
            print(f"[STEP 1] System Status: offline_demo={st['offline_demo_mode']}, telephony={st['integrations']['telephony']['status']}")
            assert st["integrations"]["telephony"]["status"] == "not_configured"

            # 2. Admin adds ration item
            rice = ration_items.create_ration_item(
                RationItemCreate(name="Rice (அரிசி)", unit="kg", total_stock=500.0, low_stock_threshold=50.0),
                p_admin, db,
            )
            print(f"[STEP 2] Created Item: {rice.name}, Total={rice.total_stock} {rice.unit}")

            # 3. Admin creates slot
            today_str = date.today().isoformat()
            slot = slots.create_slot(
                SlotCreate(collection_date=today_str, start_time="10:00 AM", end_time="11:00 AM", capacity=15, shop_id=shop.id),
                p_admin, db,
            )
            print(f"[STEP 3] Created Slot: {slot['collection_date']} {slot['start_time']}-{slot['end_time']} (cap={slot['capacity']})")

            # 4. Beneficiary registers & logs in
            ben = beneficiaries.create_beneficiary(
                BeneficiaryCreate(
                    name="Murugan K (Demo)",
                    ration_card_number="TN04-2024-8931",
                    phone_number="9876543210",
                    language_preference="ta",
                    home_shop_id=shop.id,
                ),
                _req("/api/beneficiaries/"), None, db,
            )
            login = beneficiaries.beneficiary_login(
                BeneficiaryLoginRequest(ration_card_number="TN04-2024-8931", phone_number="9876543210"),
                _req("/api/beneficiaries/login"), db,
            )
            p_ben = Principal("beneficiary", ben["id"], "beneficiary", ben["name"])
            print(f"[STEP 4] Beneficiary Logged In: {ben['name']} (masked={login['beneficiary']['masked_card']})")

            # 5. Create booking & reserve stock
            bk = bookings.create_booking(
                BookingCreate(slot_id=slot["id"], items=[BookingItemRequest(ration_item_id=rice.id, requested_quantity=10.0)]),
                p_ben, db,
            )
            otp = bk["pickup_otp"]
            assert otp is not None
            print(f"[STEP 5] Booking Confirmed: {bk['booking_reference']} (OTP issued to beneficiary only)")

            # 6. Verify stock reservation
            rice_mid = ration_items.get_ration_item(rice.id, db)
            assert rice_mid.reserved_stock == 10.0 and rice_mid.available_stock == 490.0
            print(f"[STEP 6] Stock Reserved: total={rice_mid.total_stock}, reserved={rice_mid.reserved_stock}, avail={rice_mid.available_stock}")

            # 7. Staff prepares items
            prep = bookings.update_preparation_status(bk["id"], PreparationStatusUpdate(preparation_status="READY"), p_staff, db)
            assert prep["status"] == "PREPARED"
            print(f"[STEP 7] Staff Preparation: status={prep['status']}, prep={prep['preparation_status']}")

            # 8. Attempt handover BEFORE verification -> blocked (403)
            try:
                bookings.complete_pickup(bk["id"], BookingPickupRequest(), p_staff, db)
                raise AssertionError("Expected 403 before verification!")
            except HTTPException as exc:
                assert exc.status_code == 403
                print(f"[STEP 8] Unverified Handover Blocked: HTTP {exc.status_code}")

            # 9. Verify OTP & complete handover
            v = bookings.verify_booking(bk["id"], BookingVerifyRequest(collection_otp=otp), p_staff, db)
            assert v["status"] == "VERIFIED"
            done = bookings.complete_pickup(bk["id"], BookingPickupRequest(), p_staff, db)
            assert done["status"] == "COMPLETED"
            print(f"[STEP 9] OTP Verified & Handover Recorded: status={done['status']}")

            # 10. Idempotency check
            repeat = bookings.complete_pickup(bk["id"], BookingPickupRequest(), p_staff, db)
            rice_end = ration_items.get_ration_item(rice.id, db)
            assert repeat["status"] == "COMPLETED" and rice_end.total_stock == 490.0 and rice_end.reserved_stock == 0.0
            print(f"[STEP 10] Idempotency Verified: total={rice_end.total_stock}, reserved={rice_end.reserved_stock}")

            # 11. Notification sent post-handover
            notifs = beneficiaries.get_beneficiary_notifications(ben["id"], p_ben, db)
            comp = [n for n in notifs if n.notification_type == "COLLECTION_COMPLETED"]
            assert len(comp) == 1
            print(f"[STEP 11] Post-Handover Notification: {comp[0].message_en}")

            # 12. Voice simulator safe flow (Tamil stock + verify + confirm booking)
            vs = voice.create_voice_session(VoiceSessionInit(language="ta"), db)
            vt = vs["session_token"]
            stk = voice.process_voice_utterance(VoiceProcessRequest(session_token=vt, user_transcript="பொருட்கள் இருப்பு என்ன?"), db)
            assert stk["detected_intent"] == "CHECK_STOCK"
            voice.verify_voice_session(VoiceVerifyRequest(session_token=vt, ration_card_number="TN04-2024-8931", phone_number="9876543210"), db)
            req_bk = voice.process_voice_utterance(VoiceProcessRequest(session_token=vt, user_transcript="முன்பதிவு செய்"), db)
            assert req_bk["state"] == "AWAITING_CONFIRMATION"
            conf = voice.process_voice_utterance(VoiceProcessRequest(session_token=vt, user_transcript="ஆம்"), db)
            assert conf["action_taken"] == "BOOKING_CONFIRMED"
            print(f"[STEP 12] Voice Simulator Verified (Tamil): {conf['booking_reference']}")

            # 13. Reconciliation & Audit logs
            recon = reports.get_inventory_reconciliation(p_admin, db)
            assert all(not r["has_discrepancy"] for r in recon)
            logs = reports.get_audit_logs(50, None, p_admin, db)
            assert len(logs) >= 5
            print(f"[STEP 13] Reconciliation Clean & {len(logs)} Audit Events Recorded.")

            print("\n======================================================================")
            print(" [SUCCESS] ALL 13 ISOLATED E2E CHECKS PASSED!")
            print("======================================================================")
        finally:
            db.close()
            engine.dispose()


if __name__ == "__main__":
    run_e2e_verification()
