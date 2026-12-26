import hashlib
import os
import tempfile
import threading
from datetime import date, timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.requests import Request

from app.core.config import settings
from app.core.permissions import (
    Principal,
    assert_beneficiary_owner_or_staff,
    assert_shop_scope,
    get_current_principal,
)
from app.core.security import (
    compute_twilio_signature,
    hash_password,
    utc_now,
    verify_twilio_signature,
)
from app.database import Base
from app.models import (
    AdminUser,
    AuditLog,
    AuthSession,
    Beneficiary,
    Booking,
    Notification,
    RationItem,
    Shop,
    Slot,
)
from app.routers import (
    admins,
    beneficiaries,
    bookings,
    notifications,
    ration_items,
    reports,
    slots,
    system,
    voice,
)
from app.routers.reports import sanitize_csv_cell
from app.schemas import (
    AdminCreate,
    AdminLogin,
    BeneficiaryCreate,
    BeneficiaryLoginRequest,
    BookingCancelRequest,
    BookingCreate,
    BookingItemRequest,
    BookingPickupRequest,
    BookingRescheduleRequest,
    BookingVerifyRequest,
    HandoverItemQuantity,
    PreparationStatusUpdate,
    RationItemCreate,
    RationItemStockAdjustment,
    SlotCreate,
    SlotUpdate,
    VoiceProcessRequest,
    VoiceSessionInit,
    VoiceVerifyRequest,
)
from app.services.booking_service import BookingService

test_engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def _make_request(path: str = "/api/test", method: str = "GET") -> Request:
    scope = {
        "type": "http",
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("utf-8"),
        "query_string": b"",
        "headers": [],
        "client": ("127.0.0.1", 12345),
    }
    return Request(scope)


def _seed_base(db):
    shop1 = Shop(name="Shop 1", code="SHOP-001", address="Addr 1, Anna Nagar, Chennai")
    shop2 = Shop(name="Shop 2", code="SHOP-002", address="Addr 2, Adyar, Chennai")
    db.add_all([shop1, shop2])
    db.flush()

    admin = AdminUser(
        username="admin",
        email="admin@test.local",
        full_name="Admin User",
        role="admin",
        shop_id=None,
        password_hash=hash_password("AdminPass@1"),
    )
    staff1 = AdminUser(
        username="staff1",
        email="staff1@test.local",
        full_name="Staff Shop 1",
        role="staff",
        shop_id=shop1.id,
        password_hash=hash_password("StaffPass@1"),
    )
    manager1 = AdminUser(
        username="manager1",
        email="manager1@test.local",
        full_name="Manager Shop 1",
        role="manager",
        shop_id=shop1.id,
        password_hash=hash_password("ManagerPass@1"),
    )
    staff2 = AdminUser(
        username="staff2",
        email="staff2@test.local",
        full_name="Staff Shop 2",
        role="staff",
        shop_id=shop2.id,
        password_hash=hash_password("StaffPass@2"),
    )
    auditor = AdminUser(
        username="auditor1",
        email="auditor1@test.local",
        full_name="Auditor User",
        role="auditor",
        shop_id=None,
        password_hash=hash_password("AuditPass@1"),
    )
    db.add_all([admin, staff1, manager1, staff2, auditor])
    db.commit()
    return {
        "shop1": shop1.id,
        "shop2": shop2.id,
        "admin": Principal("staff", admin.id, "admin", admin.full_name, None),
        "staff1": Principal("staff", staff1.id, "staff", staff1.full_name, shop1.id),
        "manager1": Principal("staff", manager1.id, "manager", manager1.full_name, shop1.id),
        "staff2": Principal("staff", staff2.id, "staff", staff2.full_name, shop2.id),
        "auditor": Principal("staff", auditor.id, "auditor", auditor.full_name, None),
    }


@pytest.fixture()
def ctx():
    Base.metadata.create_all(bind=test_engine)
    db = TestSessionLocal()
    base = _seed_base(db)
    yield db, base
    db.close()
    Base.metadata.drop_all(bind=test_engine)


# 1. BENEFICIARY CREATION, DUPLICATE REJECTION & PII MASKING
def test_beneficiary_lifecycle_duplicate_and_masking(ctx):
    db, base = ctx
    req = _make_request("/api/beneficiaries/", "POST")
    b_data = BeneficiaryCreate(
        name="Murugan K",
        ration_card_number="TN04-2024-8931",
        phone_number="9876543210",
        address="14, Bharathi St, Anna Nagar, Chennai",
        language_preference="ta",
        home_shop_id=base["shop1"],
    )
    created = beneficiaries.create_beneficiary(b_data, req, None, db)
    assert created["ration_card_number"] == "****8931"
    assert created["phone_number"] == "******3210"
    assert "Bharathi" not in created["address"]

    with pytest.raises(HTTPException) as dup:
        beneficiaries.create_beneficiary(b_data, req, None, db)
    assert dup.value.status_code == 400

    # Login returns real server-side token stored hashed
    login = beneficiaries.beneficiary_login(
        BeneficiaryLoginRequest(ration_card_number="TN04-2024-8931", phone_number="9876543210"),
        req,
        db,
    )
    token = login["token"]
    assert db.query(AuthSession).count() == 1
    assert db.query(AuthSession).first().token_hash == hashlib.sha256(token.encode()).hexdigest()

    # Wrong password/phone rejected
    with pytest.raises(HTTPException) as bad:
        beneficiaries.beneficiary_login(
            BeneficiaryLoginRequest(ration_card_number="TN04-2024-8931", phone_number="0000000000"),
            req,
            db,
        )
    assert bad.value.status_code == 401

    # List endpoint returns masked PII even to admin
    rows = beneficiaries.list_beneficiaries(0, 50, None, base["admin"], db)
    assert len(rows) == 1
    assert rows[0]["ration_card_number"] == "****8931"
    assert rows[0]["phone_number"] == "******3210"


# 2. UNAUTHENTICATED ACCESS REJECTED (401)
def test_missing_token_rejected():
    with pytest.raises(HTTPException) as exc:
        get_current_principal(_make_request(), None, TestSessionLocal())
    assert exc.value.status_code == 401


# 3. IDOR / BOLA PROTECTION BETWEEN BENEFICIARIES (403)
def test_beneficiary_idor_protection(ctx):
    db, base = ctx
    req = _make_request()
    b1 = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="Alice", ration_card_number="TN01-1111-1111", phone_number="9111111111"),
        req, None, db,
    )
    b2 = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="Bob", ration_card_number="TN01-2222-2222", phone_number="9222222222"),
        req, None, db,
    )
    p1 = Principal("beneficiary", b1["id"], "beneficiary", "Alice")
    p2 = Principal("beneficiary", b2["id"], "beneficiary", "Bob")

    # Alice cannot read Bob's profile, bookings, or notifications
    with pytest.raises(HTTPException) as e1:
        beneficiaries.get_beneficiary(b2["id"], p1, db)
    assert e1.value.status_code == 403

    with pytest.raises(HTTPException) as e2:
        beneficiaries.get_beneficiary_bookings(b2["id"], p1, db)
    assert e2.value.status_code == 403

    with pytest.raises(HTTPException) as e3:
        beneficiaries.get_beneficiary_notifications(b2["id"], p1, db)
    assert e3.value.status_code == 403

    # Alice cannot create a booking on Bob's behalf
    item = ration_items.create_ration_item(
        RationItemCreate(name="Rice", unit="kg", total_stock=50.0), base["admin"], db
    )
    slot = slots.create_slot(
        SlotCreate(collection_date=date.today().isoformat(), start_time="10:00 AM", end_time="11:00 AM", capacity=5, shop_id=base["shop1"]),
        base["admin"], db,
    )
    with pytest.raises(HTTPException) as e4:
        bookings.create_booking(
            BookingCreate(beneficiary_id=b2["id"], slot_id=slot["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=5.0)]),
            p1, db,
        )
    assert e4.value.status_code == 403

    # Bob creates his own booking; Alice cannot read or cancel it
    bob_booking = bookings.create_booking(
        BookingCreate(slot_id=slot["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=5.0)]),
        p2, db,
    )
    with pytest.raises(HTTPException) as e5:
        bookings.get_booking(bob_booking["id"], p1, db)
    assert e5.value.status_code == 403

    with pytest.raises(HTTPException) as e6:
        bookings.cancel_booking(bob_booking["id"], BookingCancelRequest(), p1, db)
    assert e6.value.status_code == 403


# 4. SHOP SCOPE & ROLE LEAST-PRIVILEGE ENFORCEMENT (403)
def test_shop_scope_enforcement(ctx):
    db, base = ctx
    req = _make_request()
    b1 = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="Citizen 1", ration_card_number="TN02-0001-0001", phone_number="9333333333"),
        req, None, db,
    )
    p1 = Principal("beneficiary", b1["id"], "beneficiary", "Citizen 1")
    item = ration_items.create_ration_item(
        RationItemCreate(name="Sugar", unit="kg", total_stock=50.0), base["admin"], db
    )
    slot_shop1 = slots.create_slot(
        SlotCreate(collection_date=date.today().isoformat(), start_time="10:00 AM", end_time="11:00 AM", capacity=5, shop_id=base["shop1"]),
        base["manager1"], db,
    )
    bk = bookings.create_booking(
        BookingCreate(slot_id=slot_shop1["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=2.0)]),
        p1, db,
    )

    # Staff from Shop 2 MUST be denied access to Shop 1's booking!
    with pytest.raises(HTTPException) as exc:
        bookings.get_booking_by_reference(bk["booking_reference"], base["staff2"], db)
    assert exc.value.status_code == 403

    with pytest.raises(HTTPException) as exc2:
        bookings.verify_booking(bk["id"], BookingVerifyRequest(collection_otp=bk["pickup_otp"]), base["staff2"], db)
    assert exc2.value.status_code == 403

    # Staff from Shop 1 succeeds in looking up booking
    looked = bookings.get_booking_by_reference(bk["booking_reference"], base["staff1"], db)
    assert looked["booking_reference"] == bk["booking_reference"]
    assert looked["pickup_otp"] is None  # Staff NEVER sees plain OTP in lookup response!


# 5. STOCK VALIDATION, NEGATIVE PREVENTION, MAX LIMIT & RECONCILIATION
def test_inventory_invariants_and_reconciliation(ctx):
    db, base = ctx
    item = ration_items.create_ration_item(
        RationItemCreate(name="Wheat", unit="kg", total_stock=20.0, max_per_booking=5.0),
        base["admin"], db,
    )
    # Cannot adjust stock negative
    with pytest.raises(HTTPException) as neg:
        ration_items.adjust_item_stock(
            item.id, RationItemStockAdjustment(quantity_delta=-50.0, reason="Invalid writeoff"), base["admin"], db
        )
    assert neg.value.status_code == 400

    # Max per booking enforced
    b = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="User", ration_card_number="TN03-1111-2222", phone_number="9444444444"),
        _make_request(), None, db,
    )
    pb = Principal("beneficiary", b["id"], "beneficiary", "User")
    slot = slots.create_slot(
        SlotCreate(collection_date=date.today().isoformat(), start_time="11:00 AM", end_time="12:00 PM", capacity=5, shop_id=base["shop1"]),
        base["admin"], db,
    )
    with pytest.raises(HTTPException) as over_limit:
        bookings.create_booking(
            BookingCreate(slot_id=slot["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=10.0)]),
            pb, db,
        )
    assert over_limit.value.status_code == 400
    assert "exceeds the limit" in over_limit.value.detail

    # Valid reservation shows clean reconciliation
    bookings.create_booking(
        BookingCreate(slot_id=slot["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=4.0)]),
        pb, db,
    )
    recon = reports.get_inventory_reconciliation(base["admin"], db)
    assert recon[0]["has_discrepancy"] is False
    assert recon[0]["stored_reserved"] == 4.0
    assert recon[0]["calculated_reserved"] == 4.0


# 6. SLOT FULL REJECTION, ALTERNATIVES, RESCHEDULE, CANCELLATION & ROLLBACK
def test_booking_capacity_alternatives_and_cancel(ctx):
    db, base = ctx
    b1 = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="Kavitha", ration_card_number="TN04-4412-0001", phone_number="9876543211"),
        _make_request(), None, db,
    )
    b2 = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="Ravi", ration_card_number="TN04-4412-0002", phone_number="9876543212"),
        _make_request(), None, db,
    )
    p1 = Principal("beneficiary", b1["id"], "beneficiary", "Kavitha")
    p2 = Principal("beneficiary", b2["id"], "beneficiary", "Ravi")
    item = ration_items.create_ration_item(
        RationItemCreate(name="Dal", unit="kg", total_stock=30.0), base["admin"], db
    )
    today_str = date.today().isoformat()
    s1 = slots.create_slot(SlotCreate(collection_date=today_str, start_time="10:00 AM", end_time="11:00 AM", capacity=1, shop_id=base["shop1"]), base["admin"], db)
    s2 = slots.create_slot(SlotCreate(collection_date=today_str, start_time="11:00 AM", end_time="12:00 PM", capacity=3, shop_id=base["shop1"]), base["admin"], db)

    bk1 = bookings.create_booking(
        BookingCreate(slot_id=s1["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=10.0)]),
        p1, db,
    )

    # Create second booking in s2 and ensure reducing capacity below confirmed count fails
    bk2 = bookings.create_booking(
        BookingCreate(slot_id=s2["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=5.0)]),
        p2, db,
    )
    bookings.create_booking(
        BookingCreate(slot_id=s2["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=2.0)]),
        p1, db,
    )
    with pytest.raises(HTTPException) as cap_err:
        slots.update_slot(s2["id"], SlotUpdate(capacity=1), base["admin"], db)
    assert cap_err.value.status_code == 400
    assert slots.get_slot(s1["id"], db)["remaining_capacity"] == 0

    # Full slot returns genuine alternative slot
    with pytest.raises(HTTPException) as full:
        bookings.create_booking(
            BookingCreate(slot_id=s1["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=1.0)]),
            p2, db,
        )
    assert full.value.status_code == 400
    assert full.value.detail["error"] == "SLOT_FULL"
    assert full.value.detail["alternative_slots"][0]["slot_id"] == s2["id"]

    # Insufficient stock rollback does NOT consume slot capacity
    before_count = slots.get_slot(s2["id"], db)["confirmed_bookings_count"]
    with pytest.raises(HTTPException) as no_stock:
        bookings.create_booking(
            BookingCreate(slot_id=s2["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=999.0)]),
            p2, db,
        )
    assert no_stock.value.status_code == 400
    assert slots.get_slot(s2["id"], db)["confirmed_bookings_count"] == before_count

    # Cancel releases reserved stock & restores slot capacity
    bookings.cancel_booking(bk1["id"], BookingCancelRequest(cancellation_reason="Travel"), p1, db)
    assert ration_items.get_ration_item(item.id, db).reserved_stock == 7.0
    assert slots.get_slot(s1["id"], db)["remaining_capacity"] == 1

    # Reschedule bk2 from s2 to s1 updates both slot counts accurately
    rescheduled = bookings.reschedule_booking(
        bk2["id"], BookingRescheduleRequest(new_slot_id=s1["id"]), p2, db
    )
    assert rescheduled["slot_id"] == s1["id"]
    assert slots.get_slot(s1["id"], db)["remaining_capacity"] == 0
    assert slots.get_slot(s2["id"], db)["confirmed_bookings_count"] == 1

    # Idempotency key prevents duplicate booking on retry
    idem_bk1 = bookings.create_booking(
        BookingCreate(slot_id=s2["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=2.0)], idempotency_key="retry-key-123"),
        p1, db,
    )
    idem_bk2 = bookings.create_booking(
        BookingCreate(slot_id=s2["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=2.0)], idempotency_key="retry-key-123"),
        p1, db,
    )
    assert idem_bk1["id"] == idem_bk2["id"]
    assert ration_items.get_ration_item(item.id, db).reserved_stock == 9.0


# 7. OTP EXPIRY, LOCKOUT, SINGLE-USE, HANDOVER IDEMPOTENCY & POST-HANDOVER NOTIFICATION
def test_otp_security_handover_and_notification(ctx):
    db, base = ctx
    b = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="Sangeetha", ration_card_number="TN05-5555-6666", phone_number="9555555555"),
        _make_request(), None, db,
    )
    pb = Principal("beneficiary", b["id"], "beneficiary", "Sangeetha")
    item = ration_items.create_ration_item(
        RationItemCreate(name="Rice", unit="kg", total_stock=100.0), base["admin"], db
    )
    slot = slots.create_slot(
        SlotCreate(collection_date=date.today().isoformat(), start_time="02:00 PM", end_time="03:00 PM", capacity=10, shop_id=base["shop1"]),
        base["admin"], db,
    )

    bk = bookings.create_booking(
        BookingCreate(slot_id=slot["id"], items=[BookingItemRequest(ration_item_id=item.id, requested_quantity=20.0)]),
        pb, db,
    )
    bid = bk["id"]
    otp = bk["pickup_otp"]

    # Confirm NO "COLLECTION_COMPLETED" notification exists yet
    notifs_before = beneficiaries.get_beneficiary_notifications(b["id"], pb, db)
    assert not any(n.notification_type == "COLLECTION_COMPLETED" for n in notifs_before)

    # Pickup denied before verification
    with pytest.raises(HTTPException) as early:
        bookings.complete_pickup(bid, BookingPickupRequest(), base["staff1"], db)
    assert early.value.status_code == 403

    # 3 wrong attempts lock out the OTP
    for _ in range(3):
        with pytest.raises(HTTPException):
            bookings.verify_booking(bid, BookingVerifyRequest(collection_otp="000000"), base["staff1"], db)
    with pytest.raises(HTTPException) as locked:
        bookings.verify_booking(bid, BookingVerifyRequest(collection_otp=otp), base["staff1"], db)
    assert locked.value.status_code == 403

    # Beneficiary regenerates fresh OTP
    regen = bookings.regenerate_pickup_otp(bid, pb, db)
    new_otp = regen["pickup_otp"]

    # Expired OTP rejected
    row = db.query(Booking).filter(Booking.id == bid).first()
    row.pickup_otp_expires_at = utc_now() - timedelta(minutes=1)
    db.commit()
    with pytest.raises(HTTPException) as exp_err:
        bookings.verify_booking(bid, BookingVerifyRequest(collection_otp=new_otp), base["staff1"], db)
    assert exp_err.value.status_code == 400
    assert "expired" in exp_err.value.detail.lower()

    # Regenerate valid OTP, verify once, reuse rejected
    regen2 = bookings.regenerate_pickup_otp(bid, pb, db)
    valid_otp = regen2["pickup_otp"]
    v = bookings.verify_booking(bid, BookingVerifyRequest(collection_otp=valid_otp), base["staff1"], db)
    assert v["status"] == "VERIFIED"
    with pytest.raises(HTTPException) as reuse:
        bookings.verify_booking(bid, BookingVerifyRequest(collection_otp=valid_otp), base["staff1"], db)
    assert reuse.value.status_code == 400

    # Handover with partial delivered quantity (15 of 20 reserved): releases full 20 reservation, deducts only 15 physical!
    done = bookings.complete_pickup(
        bid,
        BookingPickupRequest(handed_items=[HandoverItemQuantity(ration_item_id=item.id, delivered_quantity=15.0)]),
        base["staff1"],
        db,
    )
    assert done["status"] == "COMPLETED"
    after = ration_items.get_ration_item(item.id, db)
    assert after.total_stock == 85.0
    assert after.reserved_stock == 0.0
    assert after.available_stock == 85.0

    # Repeated handover is idempotent
    done2 = bookings.complete_pickup(bid, BookingPickupRequest(), base["staff1"], db)
    assert done2["status"] == "COMPLETED"
    assert ration_items.get_ration_item(item.id, db).total_stock == 85.0

    # "Ration received" notification NOW exists (exactly 1)
    notifs_after = beneficiaries.get_beneficiary_notifications(b["id"], pb, db)
    completed_notifs = [n for n in notifs_after if n.notification_type == "COLLECTION_COMPLETED"]
    assert len(completed_notifs) == 1
    assert "recorded as completed" in completed_notifs[0].message_en


# 8. VOICE SIMULATOR: NO UNVERIFIED BOOKING, CONFIRMATION STEP, TAMIL/ENGLISH
def test_voice_assistant_safe_flow(ctx):
    db, base = ctx
    b = beneficiaries.create_beneficiary(
        BeneficiaryCreate(name="Murugan", ration_card_number="TN04-9000-1111", phone_number="9888888888"),
        _make_request(), None, db,
    )
    ration_items.create_ration_item(
        RationItemCreate(name="Rice", unit="kg", total_stock=50.0), base["admin"], db
    )
    slots.create_slot(
        SlotCreate(collection_date=date.today().isoformat(), start_time="10:00 AM", end_time="11:00 AM", capacity=5, shop_id=base["shop1"]),
        base["admin"], db,
    )

    sess = voice.create_voice_session(VoiceSessionInit(caller_phone="9888888888", language="ta"), db)
    token = sess["session_token"]
    assert sess["is_verified"] is False  # Caller ID alone does NOT verify!

    # Stock check works publicly
    stock_res = voice.process_voice_utterance(
        VoiceProcessRequest(session_token=token, user_transcript="பொருட்கள் இருப்பு என்ன?"), db
    )
    assert stock_res["detected_intent"] == "CHECK_STOCK"

    # Booking attempt without verification is REFUSED
    unver = voice.process_voice_utterance(
        VoiceProcessRequest(session_token=token, user_transcript="முன்பதிவு செய்"), db
    )
    assert unver["state"] == "AWAITING_VERIFICATION"
    assert db.query(Booking).count() == 0

    # Verify with card + phone
    v = voice.verify_voice_session(
        VoiceVerifyRequest(session_token=token, ration_card_number="TN04-9000-1111", phone_number="9888888888"), db
    )
    assert v["verified"] is True

    # Request booking -> asks explicit confirmation first (no booking created yet!)
    ask = voice.process_voice_utterance(
        VoiceProcessRequest(session_token=token, user_transcript="Switch to English"), db
    )
    assert ask["language"] == "en"
    req_bk = voice.process_voice_utterance(
        VoiceProcessRequest(session_token=token, user_transcript="Book ration"), db
    )
    assert req_bk["state"] == "AWAITING_CONFIRMATION"
    assert db.query(Booking).count() == 0

    # Confirm with 'yes' -> creates booking!
    conf = voice.process_voice_utterance(
        VoiceProcessRequest(session_token=token, user_transcript="Yes"), db
    )
    assert conf["action_taken"] == "BOOKING_CONFIRMED"
    assert conf["booking_reference"] is not None
    assert db.query(Booking).count() == 1


# 9. TWILIO WEBHOOK SIGNATURE VALIDATION
def test_twilio_webhook_signature_validation():
    url = "https://example.com/api/voice/webhook/incoming"
    params = {"CallSid": "CA12345", "From": "+919876543210"}
    token = "test_secret_token"
    valid_sig = compute_twilio_signature(url, params, token)
    assert verify_twilio_signature(url, params, valid_sig, token) is True
    assert verify_twilio_signature(url, params, "forged_signature", token) is False
    assert verify_twilio_signature(url, params, None, token) is False


# 10. ADMIN ACCOUNT LOCKOUT & LEAST-PRIVILEGE STATUS
def test_admin_login_lockout_and_audit(ctx):
    db, base = ctx
    req = _make_request("/api/admins/login", "POST")
    # Verify RBAC dependency strictly rejects non-admin roles
    from app.core.permissions import require_roles
    admin_only = require_roles(["admin"])
    for non_admin in [base["staff1"], base["manager1"], base["auditor"]]:
        with pytest.raises(HTTPException) as deny:
            admin_only(_make_request("/api/admins/", "POST"), non_admin, db)
        assert deny.value.status_code == 403
    assert admin_only(_make_request("/api/admins/", "POST"), base["admin"], db).role == "admin"

    # 5 failed logins trigger lockout
    for _ in range(5):
        with pytest.raises(HTTPException) as bad:
            admins.login_admin(AdminLogin(username="staff1", password="wrong"), req, db)
        assert bad.value.status_code == 401
    with pytest.raises(HTTPException) as locked:
        admins.login_admin(AdminLogin(username="staff1", password="StaffPass@1"), req, db)
    assert locked.value.status_code == 429

    # Audit logs captured failed attempts
    logs = reports.get_audit_logs(50, "STAFF_LOGIN_FAILED", base["auditor"], db)
    assert len(logs) >= 5


# 11. HONEST SYSTEM & VOICE STATUS (NO FAKE PHONE NUMBER)
def test_honest_system_status_no_fake_phone(ctx):
    db, _ = ctx
    vcfg = voice.get_voice_config()
    assert vcfg["is_live_configured"] is False
    assert vcfg["service_phone_number"] == ""

    st = system.get_system_status(db)
    assert st["integrations"]["telephony"]["status"] == "not_configured"
    assert st["integrations"]["government_api"]["status"] == "not_configured"
    assert st["integrations"]["sms"]["status"] == "in_app_only"


# 12. CSV FORMULA INJECTION SANITIZATION
def test_csv_sanitization():
    assert sanitize_csv_cell("Normal Text") == "Normal Text"
    assert sanitize_csv_cell("=1+1") == "'=1+1"
    assert sanitize_csv_cell("+cmd|'/c calc'!A0") == "'+cmd|'/c calc'!A0"
    assert sanitize_csv_cell("-500") == "'-500"
    assert sanitize_csv_cell("@SUM(1,2)") == "'@SUM(1,2)"
