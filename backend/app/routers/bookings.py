from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.permissions import (
    Principal,
    assert_beneficiary_owner_or_staff,
    assert_shop_scope,
    get_current_principal,
    log_security_event,
    require_roles,
)
from app.core.security import mask_identifier
from app.database import get_db
from app.models import Beneficiary, Booking, Slot
from app.schemas import (
    BookingCancelRequest,
    BookingCreate,
    BookingPickupRequest,
    BookingRescheduleRequest,
    BookingResponse,
    BookingVerifyRequest,
    PreparationStatusUpdate,
)
from app.services.booking_service import BookingService
from app.services.verification_service import VerificationService

router = APIRouter(prefix="/bookings", tags=["Bookings"])


def _format_booking_response(b: Booking, plain_otp: Optional[str] = None) -> dict:
    items = [
        {
            "id": bi.id,
            "ration_item_id": bi.ration_item_id,
            "ration_item_name": bi.ration_item.name if bi.ration_item else "Item",
            "requested_quantity": bi.requested_quantity,
            "delivered_quantity": bi.delivered_quantity,
            "unit": bi.unit,
        }
        for bi in b.items
    ]
    return {
        "id": b.id,
        "booking_reference": b.booking_reference,
        "beneficiary_id": b.beneficiary_id,
        "beneficiary_name": b.beneficiary.name if b.beneficiary else None,
        "beneficiary_ration_card": (
            mask_identifier(b.beneficiary.ration_card_number) if b.beneficiary else None
        ),
        "slot_id": b.slot_id,
        "shop_id": b.slot.shop_id if b.slot else None,
        "shop_name": b.slot.shop.name if (b.slot and b.slot.shop) else None,
        "collection_date": b.slot.collection_date if b.slot else None,
        "slot_time": f"{b.slot.start_time} - {b.slot.end_time}" if b.slot else None,
        "status": b.status,
        "verification_status": b.verification_status,
        "preparation_status": b.preparation_status,
        "items": items,
        "pickup_otp": plain_otp,
        "pickup_otp_expires_at": b.pickup_otp_expires_at if plain_otp else None,
        "pickup_completed_at": b.pickup_completed_at,
        "pickup_notes": b.pickup_notes,
        "cancellation_reason": b.cancellation_reason,
        "created_at": b.created_at,
    }


@router.post("/", response_model=BookingResponse, status_code=201)
def create_booking(
    data: BookingCreate,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """
    Create a booking atomically with stock reservation and slot capacity enforcement.
    Beneficiaries may ONLY book for themselves.
    """
    if principal.actor_type == "beneficiary":
        if data.beneficiary_id is not None and data.beneficiary_id != principal.actor_id:
            raise HTTPException(
                status_code=403,
                detail="Access denied: beneficiaries may only create bookings for themselves.",
            )
        target_ben_id = principal.actor_id
    elif principal.role in {"manager", "admin"}:
        if data.beneficiary_id is None:
            raise HTTPException(status_code=400, detail="beneficiary_id is required.")
        target_ben_id = data.beneficiary_id
    else:
        raise HTTPException(status_code=403, detail="Your role cannot create bookings.")

    payload = BookingCreate(
        beneficiary_id=target_ben_id,
        slot_id=data.slot_id,
        items=data.items,
        idempotency_key=data.idempotency_key,
    )
    booking, plain_otp = BookingService.create_booking(
        db, payload, actor_type=principal.actor_type, actor_id=principal.actor_id
    )
    # Show plain OTP only to the owning beneficiary
    otp_to_return = plain_otp if principal.actor_type == "beneficiary" else None
    return _format_booking_response(booking, otp_to_return)


@router.get("/", response_model=List[BookingResponse])
def list_bookings(
    date: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """
    List bookings according to least-privilege role & shop scope:
    - Beneficiary: sees ONLY their own bookings.
    - Staff/Manager: sees ONLY bookings for their assigned shop.
    - District officer / Admin: sees masked summary across shops.
    """
    if principal.role in {"developer", "auditor"}:
        raise HTTPException(status_code=403, detail="Access denied: role cannot view bookings.")

    query = db.query(Booking).join(Slot)
    if principal.actor_type == "beneficiary":
        query = query.filter(Booking.beneficiary_id == principal.actor_id)
    elif principal.role in {"staff", "manager"}:
        if principal.shop_id is not None:
            query = query.filter(Slot.shop_id == principal.shop_id)

    if date:
        query = query.filter(Slot.collection_date == date.strip())
    if status:
        query = query.filter(Booking.status == status.strip().upper())
    if search:
        s = f"%{search.strip()}%"
        query = query.join(Beneficiary).filter(
            (Booking.booking_reference.ilike(s)) | (Beneficiary.name.ilike(s))
        )

    bookings = query.order_by(Booking.id.desc()).offset(skip).limit(limit).all()
    return [_format_booking_response(b) for b in bookings]


@router.get("/reference/{booking_ref}", response_model=BookingResponse)
def get_booking_by_reference(
    booking_ref: str,
    principal: Principal = Depends(require_roles(["staff", "manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Lookup booking by reference number for authorized shop pickup desk (shop-scoped)."""
    clean_ref = booking_ref.strip().upper()
    booking = db.query(Booking).filter(Booking.booking_reference == clean_ref).first()
    if not booking:
        raise HTTPException(status_code=404, detail=f"Booking reference '{clean_ref}' not found.")

    assert_shop_scope(principal, booking.slot.shop_id if booking.slot else None, db, resource="booking")
    return _format_booking_response(booking)


@router.get("/{booking_id}", response_model=BookingResponse)
def get_booking(
    booking_id: int,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Retrieve single booking with ownership and shop-scope enforcement."""
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    assert_beneficiary_owner_or_staff(principal, booking.beneficiary_id, db)
    if principal.role in {"developer", "auditor"}:
        raise HTTPException(status_code=403, detail="Access denied.")
    if principal.role in {"staff", "manager"}:
        assert_shop_scope(principal, booking.slot.shop_id if booking.slot else None, db, resource="booking")
    return _format_booking_response(booking)


@router.post("/{booking_id}/regenerate-otp")
def regenerate_pickup_otp(
    booking_id: int,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Generate a fresh single-use pickup OTP (only owning beneficiary can retrieve plain code)."""
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    if principal.actor_type != "beneficiary" or principal.actor_id != booking.beneficiary_id:
        raise HTTPException(
            status_code=403,
            detail="Only the owning beneficiary may regenerate and view their pickup OTP.",
        )

    if booking.status in ["COMPLETED", "CANCELLED"]:
        raise HTTPException(status_code=400, detail=f"Cannot regenerate OTP in '{booking.status}' state.")

    plain_otp = VerificationService.create_collection_otp(db, booking, commit=False)
    log_security_event(
        db,
        actor_type="beneficiary",
        actor_id=str(principal.actor_id),
        action="OTP_REGENERATED",
        target_type="booking",
        target_id=str(booking.id),
        details=f"Regenerated OTP for {booking.booking_reference}",
        commit=False,
    )
    db.commit()
    return {
        "booking_id": booking.id,
        "booking_reference": booking.booking_reference,
        "pickup_otp": plain_otp,
        "pickup_otp_expires_at": booking.pickup_otp_expires_at,
    }


@router.patch("/{booking_id}/reschedule", response_model=BookingResponse)
def reschedule_booking(
    booking_id: int,
    data: BookingRescheduleRequest,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    assert_beneficiary_owner_or_staff(principal, booking.beneficiary_id, db)
    if principal.actor_type == "staff" and principal.role not in {"manager", "admin"}:
        raise HTTPException(status_code=403, detail="Insufficient permissions to reschedule.")

    updated = BookingService.reschedule_booking(
        db, booking_id, data.new_slot_id, actor_type=principal.actor_type, actor_id=principal.actor_id
    )
    return _format_booking_response(updated)


@router.patch("/{booking_id}/preparation", response_model=BookingResponse)
def update_preparation_status(
    booking_id: int,
    data: PreparationStatusUpdate,
    principal: Principal = Depends(require_roles(["staff", "manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Update preparation status: PENDING -> IN_PROGRESS -> READY (shop-scoped)."""
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    assert_shop_scope(principal, booking.slot.shop_id if booking.slot else None, db, resource="booking")
    if booking.status in ["COMPLETED", "CANCELLED"]:
        raise HTTPException(status_code=400, detail=f"Cannot update preparation for {booking.status} booking.")

    booking.preparation_status = data.preparation_status
    if data.preparation_status == "READY" and booking.status == "CONFIRMED":
        booking.status = "PREPARED"

    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="UPDATE_PREPARATION",
        target_type="booking",
        target_id=str(booking.id),
        details=f"Set preparation_status={data.preparation_status} on {booking.booking_reference}",
        commit=False,
    )
    db.commit()
    db.refresh(booking)
    return _format_booking_response(booking)


@router.patch("/{booking_id}/verify")
def verify_booking(
    booking_id: int,
    data: BookingVerifyRequest,
    principal: Principal = Depends(require_roles(["staff", "manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Verify beneficiary single-use collection OTP before handover (shop-scoped)."""
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    assert_shop_scope(principal, booking.slot.shop_id if booking.slot else None, db, resource="booking")
    VerificationService.verify_booking_otp(db, booking, data.collection_otp, actor_id=principal.actor_id)
    return {
        "status": "VERIFIED",
        "booking_id": booking.id,
        "booking_reference": booking.booking_reference,
        "message": "Identity verification successful. Authorized for physical handover.",
    }


@router.patch("/{booking_id}/pickup", response_model=BookingResponse)
def complete_pickup(
    booking_id: int,
    data: BookingPickupRequest,
    principal: Principal = Depends(require_roles(["staff", "manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Complete physical handover (shop-scoped, requires VERIFIED OTP, idempotent)."""
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    assert_shop_scope(principal, booking.slot.shop_id if booking.slot else None, db, resource="booking")
    completed = BookingService.complete_pickup(
        db=db,
        booking_id=booking_id,
        staff_id=principal.actor_id,
        notes=data.notes,
        handed_items=data.handed_items,
    )
    return _format_booking_response(completed)


@router.patch("/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(
    booking_id: int,
    data: BookingCancelRequest,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Cancel booking (owning beneficiary or shop manager/admin only)."""
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    if principal.actor_type == "beneficiary":
        if principal.actor_id != booking.beneficiary_id:
            raise HTTPException(status_code=403, detail="Access denied: cannot cancel another beneficiary's booking.")
    elif principal.role in {"manager", "admin"}:
        assert_shop_scope(principal, booking.slot.shop_id if booking.slot else None, db, resource="booking")
    else:
        raise HTTPException(status_code=403, detail="Insufficient permissions to cancel booking.")

    cancelled = BookingService.cancel_booking(
        db=db,
        booking_id=booking_id,
        reason=data.cancellation_reason,
        actor_type=principal.actor_type,
        actor_id=principal.actor_id,
    )
    return _format_booking_response(cancelled)
