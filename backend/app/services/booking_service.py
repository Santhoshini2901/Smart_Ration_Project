import json
import secrets
from typing import List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models import (
    AuditLog,
    Beneficiary,
    Booking,
    BookingItem,
    DistributionTransaction,
    Slot,
)
from app.schemas import BookingCreate, HandoverItemQuantity
from app.services.inventory_service import InventoryService
from app.services.notification_service import NotificationService
from app.services.verification_service import VerificationService


def _lock_slot(db: Session, slot_id: int) -> Optional[Slot]:
    query = db.query(Slot).filter(Slot.id == slot_id)
    if db.bind is not None and not db.bind.dialect.name.startswith("sqlite"):
        query = query.with_for_update()
    return query.first()


def _lock_booking(db: Session, booking_id: int) -> Optional[Booking]:
    query = db.query(Booking).filter(Booking.id == booking_id)
    if db.bind is not None and not db.bind.dialect.name.startswith("sqlite"):
        query = query.with_for_update()
    return query.first()


class BookingService:
    @staticmethod
    def get_alternative_slots(
        db: Session,
        date: str,
        exclude_slot_id: int,
        shop_id: Optional[int] = None,
        limit: int = 4,
    ) -> List[Slot]:
        """Find genuine alternative active slots with remaining capacity."""
        query = db.query(Slot).filter(
            Slot.is_active == True,
            Slot.id != exclude_slot_id,
            Slot.confirmed_bookings_count < Slot.capacity,
        )
        if shop_id is not None:
            query = query.filter(Slot.shop_id == shop_id)
        return (
            query.order_by(Slot.collection_date.asc(), Slot.start_time.asc())
            .limit(limit)
            .all()
        )

    @staticmethod
    def create_booking(
        db: Session,
        data: BookingCreate,
        actor_type: str = "beneficiary",
        actor_id: Optional[int] = None,
    ) -> Tuple[Booking, Optional[str]]:
        """
        Atomically create a booking with stock reservation and slot capacity enforcement.
        Supports optional idempotency_key to prevent duplicate bookings on retries.
        """
        # Idempotency check
        if data.idempotency_key:
            existing = (
                db.query(Booking)
                .filter(Booking.idempotency_key == data.idempotency_key.strip())
                .first()
            )
            if existing:
                return existing, None

        beneficiary = (
            db.query(Beneficiary)
            .filter(Beneficiary.id == data.beneficiary_id, Beneficiary.is_active == True)
            .first()
        )
        if not beneficiary:
            raise HTTPException(status_code=404, detail="Active beneficiary not found.")

        if not data.items:
            raise HTTPException(status_code=400, detail="At least one ration item must be selected.")

        # Deduplicate items in case the same item appears twice in the request
        merged_quantities = {}
        for req_item in data.items:
            if req_item.requested_quantity <= 0:
                raise HTTPException(status_code=400, detail="Item quantities must be greater than zero.")
            merged_quantities[req_item.ration_item_id] = (
                merged_quantities.get(req_item.ration_item_id, 0.0) + req_item.requested_quantity
            )

        try:
            slot = _lock_slot(db, data.slot_id)
            if not slot or not slot.is_active:
                raise HTTPException(status_code=404, detail="Selected collection slot not found or inactive.")

            if slot.confirmed_bookings_count >= slot.capacity:
                alternatives = BookingService.get_alternative_slots(
                    db, slot.collection_date, slot.id, shop_id=slot.shop_id
                )
                alt_info = [
                    {
                        "slot_id": alt.id,
                        "date": alt.collection_date,
                        "time": f"{alt.start_time} - {alt.end_time}",
                        "remaining_capacity": max(0, alt.capacity - alt.confirmed_bookings_count),
                    }
                    for alt in alternatives
                ]
                raise HTTPException(
                    status_code=400,
                    detail={
                        "error": "SLOT_FULL",
                        "message": (
                            f"Requested slot ({slot.start_time} - {slot.end_time}) on "
                            f"{slot.collection_date} is fully booked."
                        ),
                        "alternative_slots": alt_info,
                    },
                )

            today_str = utc_now().strftime("%Y%m%d")
            booking_ref = f"BK-{today_str}-{secrets.token_hex(3).upper()}"

            # Reserve stock for every requested item BEFORE modifying slot count
            reserved_booking_items = []
            for item_id, qty in merged_quantities.items():
                item = InventoryService.reserve_stock(
                    db, item_id, qty, booking_ref, user_id=actor_id
                )
                reserved_booking_items.append((item_id, qty, item.unit))

            # Increment slot occupancy atomically
            slot.confirmed_bookings_count += 1

            booking = Booking(
                booking_reference=booking_ref,
                idempotency_key=data.idempotency_key.strip() if data.idempotency_key else None,
                beneficiary_id=beneficiary.id,
                slot_id=slot.id,
                status="CONFIRMED",
                verification_status="UNVERIFIED",
                preparation_status="PENDING",
                created_at=utc_now(),
                updated_at=utc_now(),
            )
            db.add(booking)
            db.flush()

            for item_id, qty, unit in reserved_booking_items:
                db.add(
                    BookingItem(
                        booking_id=booking.id,
                        ration_item_id=item_id,
                        requested_quantity=qty,
                        unit=unit,
                    )
                )

            # Generate OTP and notification WITHOUT premature commit!
            plain_otp = VerificationService.create_collection_otp(db, booking, commit=False)
            NotificationService.notify_booking_confirmed(
                db,
                beneficiary,
                booking_ref,
                slot.collection_date,
                f"{slot.start_time} - {slot.end_time}",
                commit=False,
            )

            db.add(
                AuditLog(
                    actor_type=actor_type,
                    actor_id=str(actor_id or beneficiary.id),
                    action="CREATE_BOOKING",
                    target_type="booking",
                    target_id=str(booking.id),
                    details=f"Booking created: {booking_ref} ({len(reserved_booking_items)} item(s))",
                    created_at=utc_now(),
                )
            )

            db.commit()
            db.refresh(booking)
            return booking, plain_otp

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def reschedule_booking(
        db: Session,
        booking_id: int,
        new_slot_id: int,
        actor_type: str = "beneficiary",
        actor_id: Optional[int] = None,
    ) -> Booking:
        """Move an active booking to another slot with capacity checks."""
        try:
            booking = _lock_booking(db, booking_id)
            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found.")
            if booking.status in ["COMPLETED", "CANCELLED"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Cannot reschedule booking in '{booking.status}' state.",
                )
            if booking.slot_id == new_slot_id:
                return booking

            old_slot = _lock_slot(db, booking.slot_id)
            new_slot = _lock_slot(db, new_slot_id)
            if not new_slot or not new_slot.is_active:
                raise HTTPException(status_code=404, detail="Target slot not found or inactive.")
            if new_slot.confirmed_bookings_count >= new_slot.capacity:
                raise HTTPException(status_code=400, detail="Target slot is full.")

            if old_slot:
                old_slot.confirmed_bookings_count = max(0, old_slot.confirmed_bookings_count - 1)
            new_slot.confirmed_bookings_count += 1
            booking.slot_id = new_slot.id
            booking.updated_at = utc_now()

            if booking.beneficiary:
                NotificationService.notify_booking_rescheduled(
                    db,
                    booking.beneficiary,
                    booking.booking_reference,
                    new_slot.collection_date,
                    f"{new_slot.start_time} - {new_slot.end_time}",
                    commit=False,
                )

            db.add(
                AuditLog(
                    actor_type=actor_type,
                    actor_id=str(actor_id) if actor_id else None,
                    action="RESCHEDULE_BOOKING",
                    target_type="booking",
                    target_id=str(booking.id),
                    details=(
                        f"Rescheduled {booking.booking_reference} to slot #{new_slot.id} "
                        f"({new_slot.collection_date} {new_slot.start_time})"
                    ),
                    created_at=utc_now(),
                )
            )
            db.commit()
            db.refresh(booking)
            return booking
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def cancel_booking(
        db: Session,
        booking_id: int,
        reason: str = "Cancelled by user",
        actor_type: str = "beneficiary",
        actor_id: Optional[int] = None,
    ) -> Booking:
        """Cancel booking, release reserved stock, restore slot capacity atomically."""
        try:
            booking = _lock_booking(db, booking_id)
            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found.")
            if booking.status in ["COMPLETED", "CANCELLED"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Cannot cancel booking with current status: '{booking.status}'",
                )

            for item in booking.items:
                InventoryService.release_stock(
                    db,
                    item.ration_item_id,
                    item.requested_quantity,
                    booking.booking_reference,
                    reason,
                    user_id=actor_id,
                )

            if booking.slot:
                booking.slot.confirmed_bookings_count = max(
                    0, booking.slot.confirmed_bookings_count - 1
                )

            booking.status = "CANCELLED"
            booking.cancellation_reason = reason
            booking.pickup_otp_hash = None
            booking.pickup_otp_used = True
            booking.updated_at = utc_now()

            if booking.beneficiary:
                NotificationService.notify_booking_cancelled(
                    db, booking.beneficiary, booking.booking_reference, reason, commit=False
                )

            db.add(
                AuditLog(
                    actor_type=actor_type,
                    actor_id=str(actor_id) if actor_id else None,
                    action="CANCEL_BOOKING",
                    target_type="booking",
                    target_id=str(booking.id),
                    details=f"Booking {booking.booking_reference} cancelled. Reason: {reason}",
                    created_at=utc_now(),
                )
            )
            db.commit()
            db.refresh(booking)
            return booking
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def complete_pickup(
        db: Session,
        booking_id: int,
        staff_id: Optional[int] = None,
        notes: Optional[str] = None,
        handed_items: Optional[List[HandoverItemQuantity]] = None,
    ) -> Booking:
        """
        Atomically complete physical handover:
        1. Idempotent if already COMPLETED.
        2. Enforce VERIFIED identity state.
        3. Deduct actual physical stock & release full reservation once.
        4. Record DistributionTransaction.
        5. Create 'Ration Received' confirmation notification ONLY after handover commit.
        """
        try:
            booking = _lock_booking(db, booking_id)
            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found.")

            # Idempotency check
            if booking.status == "COMPLETED":
                return booking

            if booking.status == "CANCELLED":
                raise HTTPException(status_code=400, detail="Cannot complete pickup for a cancelled booking.")

            if booking.verification_status != "VERIFIED":
                raise HTTPException(
                    status_code=403,
                    detail="Pickup denied: Identity verification must be completed first with valid collection code.",
                )

            override_map = {h.ration_item_id: h.delivered_quantity for h in (handed_items or [])}
            items_summary_list = []

            for item in booking.items:
                delivered_qty = override_map.get(item.ration_item_id, item.requested_quantity)
                InventoryService.deduct_collected_stock(
                    db=db,
                    item_id=item.ration_item_id,
                    reserved_quantity=item.requested_quantity,
                    delivered_quantity=delivered_qty,
                    booking_ref=booking.booking_reference,
                    staff_id=staff_id,
                )
                item.delivered_quantity = delivered_qty
                item_name = item.ration_item.name if item.ration_item else f"Item #{item.ration_item_id}"
                items_summary_list.append(f"{item_name}: {delivered_qty} {item.unit}")

            items_summary_str = ", ".join(items_summary_list)

            booking.status = "COMPLETED"
            booking.pickup_completed_at = utc_now()
            booking.pickup_staff_id = staff_id
            booking.pickup_notes = notes
            booking.updated_at = utc_now()

            shop_id = booking.slot.shop_id if booking.slot else None
            db.add(
                DistributionTransaction(
                    booking_id=booking.id,
                    beneficiary_id=booking.beneficiary_id,
                    shop_id=shop_id,
                    staff_id=staff_id,
                    items_summary=json.dumps(items_summary_list, ensure_ascii=False),
                    created_at=utc_now(),
                )
            )

            # Notification queued/committed ONLY inside the handover commit transaction
            if booking.beneficiary:
                NotificationService.notify_handover_completed(
                    db,
                    booking.beneficiary,
                    booking.booking_reference,
                    items_summary_str,
                    commit=False,
                )

            db.add(
                AuditLog(
                    actor_type="staff",
                    actor_id=str(staff_id) if staff_id else "staff",
                    action="COMPLETE_PICKUP",
                    target_type="booking",
                    target_id=str(booking.id),
                    details=(
                        f"Handover completed for {booking.booking_reference}. "
                        f"Items: {items_summary_str}."
                    ),
                    created_at=utc_now(),
                )
            )

            db.commit()
            db.refresh(booking)
            return booking
        except Exception:
            db.rollback()
            raise
