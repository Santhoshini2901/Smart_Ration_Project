from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.permissions import (
    Principal,
    assert_shop_scope,
    log_security_event,
    require_roles,
)
from app.core.security import utc_now
from app.database import get_db
from app.models import Slot
from app.schemas import SlotCreate, SlotResponse, SlotUpdate

router = APIRouter(prefix="/slots", tags=["Slots"])


def _format_slot(slot: Slot) -> dict:
    return {
        "id": slot.id,
        "collection_date": slot.collection_date,
        "start_time": slot.start_time,
        "end_time": slot.end_time,
        "capacity": slot.capacity,
        "confirmed_bookings_count": slot.confirmed_bookings_count,
        "remaining_capacity": max(0, slot.capacity - slot.confirmed_bookings_count),
        "is_active": slot.is_active,
        "shop_id": slot.shop_id,
        "shop_name": slot.shop.name if slot.shop else None,
    }


@router.post("/", response_model=SlotResponse, status_code=201)
def create_slot(
    data: SlotCreate,
    principal: Principal = Depends(require_roles(["manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Create a new collection appointment slot (manager/admin only)."""
    target_shop_id = data.shop_id if data.shop_id is not None else principal.shop_id
    assert_shop_scope(principal, target_shop_id, db, resource="slot")

    slot = Slot(
        collection_date=data.collection_date.strip(),
        start_time=data.start_time.strip(),
        end_time=data.end_time.strip(),
        capacity=data.capacity,
        confirmed_bookings_count=0,
        shop_id=target_shop_id,
        is_active=True,
        created_at=utc_now(),
    )
    db.add(slot)
    db.flush()
    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="CREATE_SLOT",
        target_type="slot",
        target_id=str(slot.id),
        details=f"Created slot {slot.collection_date} {slot.start_time}-{slot.end_time} (cap {slot.capacity})",
        commit=False,
    )
    db.commit()
    db.refresh(slot)
    return _format_slot(slot)


@router.get("/", response_model=List[SlotResponse])
def list_slots(
    date: Optional[str] = None,
    shop_id: Optional[int] = None,
    active_only: bool = True,
    db: Session = Depends(get_db),
):
    """Public listing of collection slots, optionally filtered by date or shop."""
    query = db.query(Slot)
    if active_only:
        query = query.filter(Slot.is_active == True)
    if date:
        query = query.filter(Slot.collection_date == date.strip())
    if shop_id is not None:
        query = query.filter(Slot.shop_id == shop_id)

    slots = query.order_by(Slot.collection_date.asc(), Slot.start_time.asc()).all()
    return [_format_slot(s) for s in slots]


@router.get("/{slot_id}", response_model=SlotResponse)
def get_slot(slot_id: int, db: Session = Depends(get_db)):
    slot = db.query(Slot).filter(Slot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    return _format_slot(slot)


@router.patch("/{slot_id}", response_model=SlotResponse)
def update_slot(
    slot_id: int,
    data: SlotUpdate,
    principal: Principal = Depends(require_roles(["manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Update slot capacity or active status (cannot reduce below confirmed bookings)."""
    slot = db.query(Slot).filter(Slot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")

    assert_shop_scope(principal, slot.shop_id, db, resource="slot")

    if data.capacity is not None:
        if data.capacity < slot.confirmed_bookings_count:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Cannot reduce capacity to {data.capacity}. "
                    f"There are already {slot.confirmed_bookings_count} confirmed bookings."
                ),
            )
        slot.capacity = data.capacity
    if data.start_time is not None:
        slot.start_time = data.start_time.strip()
    if data.end_time is not None:
        slot.end_time = data.end_time.strip()
    if data.is_active is not None:
        slot.is_active = data.is_active

    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="UPDATE_SLOT",
        target_type="slot",
        target_id=str(slot.id),
        details=f"Updated slot #{slot.id} (capacity={slot.capacity}, active={slot.is_active})",
        commit=False,
    )
    db.commit()
    db.refresh(slot)
    return _format_slot(slot)
