from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models import RationItem, StockMovement


def _lock_item(db: Session, item_id: int) -> Optional[RationItem]:
    query = db.query(RationItem).filter(RationItem.id == item_id)
    if db.bind is not None and not db.bind.dialect.name.startswith("sqlite"):
        query = query.with_for_update()
    return query.first()


class InventoryService:
    @staticmethod
    def reserve_stock(
        db: Session,
        item_id: int,
        quantity: float,
        booking_ref: str,
        user_id: Optional[int] = None,
    ) -> RationItem:
        if quantity <= 0:
            raise HTTPException(status_code=400, detail="Requested quantity must be greater than zero.")

        item = _lock_item(db, item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Ration item with ID {item_id} not found")
        if not item.is_active:
            raise HTTPException(status_code=400, detail=f"Ration item '{item.name}' is currently inactive")
        if item.max_per_booking is not None and quantity > item.max_per_booking:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Requested quantity ({quantity} {item.unit}) exceeds the limit "
                    f"of {item.max_per_booking} {item.unit} per booking for '{item.name}'."
                ),
            )

        current_available = round(item.total_stock - item.reserved_stock, 4)
        if current_available < quantity:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Insufficient available stock for '{item.name}'. "
                    f"Available: {current_available} {item.unit}, Requested: {quantity} {item.unit}"
                ),
            )

        prev_available = item.available_stock
        item.reserved_stock = round(item.reserved_stock + quantity, 4)
        item.available_stock = max(0.0, round(item.total_stock - item.reserved_stock, 4))
        item.updated_at = utc_now()

        db.add(
            StockMovement(
                ration_item_id=item.id,
                change_type="RESERVATION",
                quantity=quantity,
                unit=item.unit,
                previous_stock=prev_available,
                new_stock=item.available_stock,
                reason=f"Stock reserved for booking {booking_ref}",
                performed_by_user_id=user_id,
                created_at=utc_now(),
            )
        )
        return item

    @staticmethod
    def release_stock(
        db: Session,
        item_id: int,
        quantity: float,
        booking_ref: str,
        reason: str = "Cancellation",
        user_id: Optional[int] = None,
    ) -> RationItem:
        item = _lock_item(db, item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Ration item with ID {item_id} not found")

        prev_available = item.available_stock
        item.reserved_stock = max(0.0, round(item.reserved_stock - quantity, 4))
        item.available_stock = max(0.0, round(item.total_stock - item.reserved_stock, 4))
        item.updated_at = utc_now()

        db.add(
            StockMovement(
                ration_item_id=item.id,
                change_type="RELEASE",
                quantity=quantity,
                unit=item.unit,
                previous_stock=prev_available,
                new_stock=item.available_stock,
                reason=f"Stock released for booking {booking_ref} ({reason})",
                performed_by_user_id=user_id,
                created_at=utc_now(),
            )
        )
        return item

    @staticmethod
    def deduct_collected_stock(
        db: Session,
        item_id: int,
        reserved_quantity: float,
        delivered_quantity: float,
        booking_ref: str,
        staff_id: Optional[int] = None,
    ) -> RationItem:
        """Deduct actual handed-over physical stock and release the entire reserved amount."""
        if delivered_quantity < 0:
            raise HTTPException(status_code=400, detail="Delivered quantity cannot be negative.")
        if delivered_quantity > reserved_quantity:
            raise HTTPException(
                status_code=400,
                detail="Delivered quantity cannot exceed the reserved booking quantity.",
            )

        item = _lock_item(db, item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Ration item with ID {item_id} not found")

        if item.total_stock < delivered_quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient physical stock for '{item.name}'.",
            )

        prev_total = item.total_stock
        item.total_stock = max(0.0, round(item.total_stock - delivered_quantity, 4))
        item.reserved_stock = max(0.0, round(item.reserved_stock - reserved_quantity, 4))
        item.available_stock = max(0.0, round(item.total_stock - item.reserved_stock, 4))
        item.updated_at = utc_now()

        db.add(
            StockMovement(
                ration_item_id=item.id,
                change_type="PICKUP_DELIVERY",
                quantity=delivered_quantity,
                unit=item.unit,
                previous_stock=prev_total,
                new_stock=item.total_stock,
                reason=(
                    f"Physical handover completed for booking {booking_ref} "
                    f"(delivered {delivered_quantity} of {reserved_quantity} reserved)"
                ),
                performed_by_user_id=staff_id,
                created_at=utc_now(),
            )
        )
        return item

    @staticmethod
    def adjust_stock(
        db: Session,
        item_id: int,
        quantity_delta: float,
        reason: str,
        change_type: str = "ADJUSTMENT",
        user_id: Optional[int] = None,
    ) -> RationItem:
        if quantity_delta == 0:
            raise HTTPException(status_code=400, detail="Quantity adjustment cannot be zero.")

        item = _lock_item(db, item_id)
        if not item:
            raise HTTPException(status_code=404, detail=f"Ration item with ID {item_id} not found")

        new_total = round(item.total_stock + quantity_delta, 4)
        if new_total < 0:
            raise HTTPException(status_code=400, detail="Stock cannot be negative.")
        if new_total < item.reserved_stock:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Cannot reduce total stock below currently reserved stock "
                    f"({item.reserved_stock} {item.unit})."
                ),
            )

        prev_total = item.total_stock
        item.total_stock = new_total
        item.available_stock = max(0.0, round(item.total_stock - item.reserved_stock, 4))
        item.updated_at = utc_now()

        db.add(
            StockMovement(
                ration_item_id=item.id,
                change_type=change_type,
                quantity=abs(quantity_delta),
                unit=item.unit,
                previous_stock=prev_total,
                new_stock=item.total_stock,
                reason=reason,
                performed_by_user_id=user_id,
                created_at=utc_now(),
            )
        )
        db.commit()
        db.refresh(item)
        return item
