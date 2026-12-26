from datetime import date
from typing import Any, Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import (
    Beneficiary,
    Booking,
    BookingItem,
    DistributionTransaction,
    RationItem,
    Slot,
)


class ReportingService:
    @staticmethod
    def get_dashboard_summary(db: Session, shop_id: Optional[int] = None) -> Dict[str, Any]:
        ben_q = db.query(func.count(Beneficiary.id)).filter(Beneficiary.is_active == True)
        if shop_id is not None:
            ben_q = ben_q.filter(Beneficiary.home_shop_id == shop_id)
        total_beneficiaries = ben_q.scalar() or 0

        today_str = date.today().isoformat()
        today_q = db.query(func.count(Booking.id)).join(Slot).filter(Slot.collection_date == today_str)
        pending_q = db.query(func.count(Booking.id)).join(Slot).filter(
            Booking.status.in_(["CONFIRMED", "PREPARED", "VERIFIED"])
        )
        completed_q = db.query(func.count(Booking.id)).join(Slot).filter(Booking.status == "COMPLETED")
        cancelled_q = db.query(func.count(Booking.id)).join(Slot).filter(Booking.status == "CANCELLED")

        if shop_id is not None:
            today_q = today_q.filter(Slot.shop_id == shop_id)
            pending_q = pending_q.filter(Slot.shop_id == shop_id)
            completed_q = completed_q.filter(Slot.shop_id == shop_id)
            cancelled_q = cancelled_q.filter(Slot.shop_id == shop_id)

        items = db.query(RationItem).filter(RationItem.is_active == True).all()
        total_physical = sum(item.total_stock for item in items)
        total_reserved = sum(item.reserved_stock for item in items)
        total_available = sum(item.available_stock for item in items)
        low_stock_count = sum(1 for item in items if item.available_stock <= item.low_stock_threshold)

        return {
            "total_beneficiaries": total_beneficiaries,
            "today_bookings": today_q.scalar() or 0,
            "pending_pickups": pending_q.scalar() or 0,
            "completed_collections": completed_q.scalar() or 0,
            "cancelled_bookings": cancelled_q.scalar() or 0,
            "low_stock_items_count": low_stock_count,
            "total_physical_stock": round(total_physical, 2),
            "total_reserved_stock": round(total_reserved, 2),
            "total_available_stock": round(total_available, 2),
        }

    @staticmethod
    def get_reconciliation_report(db: Session) -> List[Dict[str, Any]]:
        """Compare stored reserved_stock against active uncollected BookingItems."""
        items = db.query(RationItem).all()
        results = []
        for item in items:
            active_reserved = (
                db.query(func.coalesce(func.sum(BookingItem.requested_quantity), 0.0))
                .join(Booking)
                .filter(
                    BookingItem.ration_item_id == item.id,
                    Booking.status.in_(["CONFIRMED", "PREPARED", "VERIFIED"]),
                )
                .scalar()
                or 0.0
            )
            expected_available = max(0.0, round(item.total_stock - active_reserved, 4))
            has_discrepancy = (
                abs(round(item.reserved_stock, 4) - round(active_reserved, 4)) > 0.001
                or abs(round(item.available_stock, 4) - expected_available) > 0.001
            )
            results.append(
                {
                    "item_id": item.id,
                    "name": item.name,
                    "unit": item.unit,
                    "total_stock": round(item.total_stock, 4),
                    "stored_reserved": round(item.reserved_stock, 4),
                    "calculated_reserved": round(active_reserved, 4),
                    "stored_available": round(item.available_stock, 4),
                    "calculated_available": expected_available,
                    "has_discrepancy": has_discrepancy,
                }
            )
        return results

    @staticmethod
    def get_slot_occupancy_report(db: Session, shop_id: Optional[int] = None) -> List[Dict[str, Any]]:
        query = db.query(Slot)
        if shop_id is not None:
            query = query.filter(Slot.shop_id == shop_id)
        slots = query.order_by(Slot.collection_date.asc(), Slot.start_time.asc()).all()
        return [
            {
                "slot_id": s.id,
                "collection_date": s.collection_date,
                "time_window": f"{s.start_time} - {s.end_time}",
                "capacity": s.capacity,
                "booked": s.confirmed_bookings_count,
                "remaining": max(0, s.capacity - s.confirmed_bookings_count),
                "occupancy_percent": round((s.confirmed_bookings_count / s.capacity) * 100, 1) if s.capacity else 0.0,
                "shop_id": s.shop_id,
            }
            for s in slots
        ]

    @staticmethod
    def get_item_distribution_report(db: Session, shop_id: Optional[int] = None) -> List[Dict[str, Any]]:
        items = db.query(RationItem).order_by(RationItem.name.asc()).all()
        out = []
        for item in items:
            q = (
                db.query(
                    func.coalesce(func.sum(BookingItem.delivered_quantity), 0.0),
                    func.count(BookingItem.id),
                )
                .join(Booking)
                .join(Slot)
                .filter(BookingItem.ration_item_id == item.id, Booking.status == "COMPLETED")
            )
            if shop_id is not None:
                q = q.filter(Slot.shop_id == shop_id)
            delivered_total, tx_count = q.first() or (0.0, 0)
            out.append(
                {
                    "item_id": item.id,
                    "name": item.name,
                    "unit": item.unit,
                    "total_delivered": round(delivered_total or 0.0, 2),
                    "completed_bookings": tx_count or 0,
                    "current_available": round(item.available_stock, 2),
                }
            )
        return out
