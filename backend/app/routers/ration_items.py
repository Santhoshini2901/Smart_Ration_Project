from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.permissions import Principal, log_security_event, require_roles
from app.core.security import utc_now
from app.database import get_db
from app.models import RationItem, StockMovement
from app.schemas import (
    RationItemCreate,
    RationItemResponse,
    RationItemStockAdjustment,
    RationItemUpdate,
    StockMovementResponse,
)
from app.services.inventory_service import InventoryService

router = APIRouter(prefix="/ration-items", tags=["Ration Items"])


@router.post("/", response_model=RationItemResponse, status_code=201)
def create_ration_item(
    data: RationItemCreate,
    principal: Principal = Depends(require_roles(["manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Add a new ration item with initial stock (manager/admin only)."""
    name_clean = data.name.strip()
    existing = db.query(RationItem).filter(RationItem.name.ilike(name_clean)).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Item '{name_clean}' already exists.")

    item = RationItem(
        name=name_clean,
        unit=data.unit.strip().lower(),
        total_stock=data.total_stock,
        reserved_stock=0.0,
        available_stock=data.total_stock,
        low_stock_threshold=data.low_stock_threshold,
        max_per_booking=data.max_per_booking,
        description=data.description,
        created_at=utc_now(),
        updated_at=utc_now(),
    )
    db.add(item)
    db.flush()

    if data.total_stock > 0:
        db.add(
            StockMovement(
                ration_item_id=item.id,
                change_type="RESTOCK",
                quantity=data.total_stock,
                unit=item.unit,
                previous_stock=0.0,
                new_stock=data.total_stock,
                reason="Initial stock creation",
                performed_by_user_id=principal.actor_id,
                created_at=utc_now(),
            )
        )

    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="CREATE_RATION_ITEM",
        target_type="ration_item",
        target_id=str(item.id),
        details=f"Created item '{item.name}' with {data.total_stock} {item.unit}",
        commit=False,
    )
    db.commit()
    db.refresh(item)
    return item


@router.get("/", response_model=List[RationItemResponse])
def list_ration_items(active_only: bool = True, db: Session = Depends(get_db)):
    """Public availability listing of ration items and stock counts."""
    query = db.query(RationItem)
    if active_only:
        query = query.filter(RationItem.is_active == True)
    return query.order_by(RationItem.name.asc()).all()


@router.get("/movements/all", response_model=List[StockMovementResponse])
def list_all_stock_movements(
    limit: int = Query(100, ge=1, le=500),
    principal: Principal = Depends(require_roles(["staff", "manager", "district_officer", "admin", "auditor"])),
    db: Session = Depends(get_db),
):
    """Retrieve recent stock movement history across all items."""
    movements = db.query(StockMovement).order_by(StockMovement.id.desc()).limit(limit).all()
    return [
        {
            "id": m.id,
            "ration_item_id": m.ration_item_id,
            "ration_item_name": m.ration_item.name if m.ration_item else "",
            "change_type": m.change_type,
            "quantity": m.quantity,
            "unit": m.unit,
            "previous_stock": m.previous_stock,
            "new_stock": m.new_stock,
            "reason": m.reason,
            "created_at": m.created_at,
        }
        for m in movements
    ]


@router.get("/{item_id}", response_model=RationItemResponse)
def get_ration_item(item_id: int, db: Session = Depends(get_db)):
    """Retrieve single ration item details."""
    item = db.query(RationItem).filter(RationItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Ration item not found")
    return item


@router.patch("/{item_id}", response_model=RationItemResponse)
def update_ration_item(
    item_id: int,
    data: RationItemUpdate,
    principal: Principal = Depends(require_roles(["manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Update item metadata (manager/admin only)."""
    item = db.query(RationItem).filter(RationItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Ration item not found")

    if data.name is not None:
        item.name = data.name.strip()
    if data.unit is not None:
        item.unit = data.unit.strip().lower()
    if data.low_stock_threshold is not None:
        item.low_stock_threshold = data.low_stock_threshold
    if data.max_per_booking is not None:
        item.max_per_booking = data.max_per_booking
    if data.description is not None:
        item.description = data.description
    if data.is_active is not None:
        item.is_active = data.is_active
    item.updated_at = utc_now()

    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="UPDATE_RATION_ITEM",
        target_type="ration_item",
        target_id=str(item.id),
        details=f"Updated metadata for '{item.name}'",
        commit=False,
    )
    db.commit()
    db.refresh(item)
    return item


@router.patch("/{item_id}/stock", response_model=RationItemResponse)
def adjust_item_stock(
    item_id: int,
    data: RationItemStockAdjustment,
    principal: Principal = Depends(require_roles(["manager", "admin"])),
    db: Session = Depends(get_db),
):
    """Adjust stock with audit record (manager/admin only)."""
    item = InventoryService.adjust_stock(
        db=db,
        item_id=item_id,
        quantity_delta=data.quantity_delta,
        reason=data.reason,
        change_type=data.change_type,
        user_id=principal.actor_id,
    )
    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="ADJUST_STOCK",
        target_type="ration_item",
        target_id=str(item.id),
        details=f"Adjusted '{item.name}' by {data.quantity_delta} {item.unit} ({data.reason})",
    )
    return item


@router.get("/{item_id}/movements", response_model=List[StockMovementResponse])
def get_stock_movements(
    item_id: int,
    principal: Principal = Depends(require_roles(["staff", "manager", "district_officer", "admin", "auditor"])),
    db: Session = Depends(get_db),
):
    """Get complete stock movement audit history for an item."""
    movements = (
        db.query(StockMovement)
        .filter(StockMovement.ration_item_id == item_id)
        .order_by(StockMovement.id.desc())
        .all()
    )
    return [
        {
            "id": m.id,
            "ration_item_id": m.ration_item_id,
            "ration_item_name": m.ration_item.name if m.ration_item else "",
            "change_type": m.change_type,
            "quantity": m.quantity,
            "unit": m.unit,
            "previous_stock": m.previous_stock,
            "new_stock": m.new_stock,
            "reason": m.reason,
            "created_at": m.created_at,
        }
        for m in movements
    ]
