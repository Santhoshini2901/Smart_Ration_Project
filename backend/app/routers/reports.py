import csv
import io
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.permissions import Principal, log_security_event, require_roles
from app.core.security import utc_now
from app.database import get_db
from app.models import AuditLog, Booking, DistributionTransaction
from app.schemas import AuditLogResponse, DashboardSummaryResponse
from app.services.reporting_service import ReportingService

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


def sanitize_csv_cell(val: Any) -> str:
    """Prevent CSV Formula Injection attacks by prefixing dangerous leading chars."""
    text = str(val if val is not None else "")
    if text.startswith(("=", "+", "-", "@", "\t", "\r")):
        return f"'{text}"
    return text


@router.get("/dashboard", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    principal: Principal = Depends(
        require_roles(["staff", "manager", "district_officer", "admin", "auditor"])
    ),
    db: Session = Depends(get_db),
):
    """Retrieve live KPI metrics scoped to the authenticated user's shop or district."""
    shop_filter = principal.shop_id if principal.role in {"staff", "manager"} else None
    return ReportingService.get_dashboard_summary(db, shop_id=shop_filter)


@router.get("/reconciliation")
def get_inventory_reconciliation(
    principal: Principal = Depends(require_roles(["manager", "district_officer", "admin", "auditor"])),
    db: Session = Depends(get_db),
):
    """Compare stored reserved/available stock against active uncollected bookings."""
    return ReportingService.get_reconciliation_report(db)


@router.get("/slot-occupancy")
def get_slot_occupancy(
    principal: Principal = Depends(
        require_roles(["staff", "manager", "district_officer", "admin", "auditor"])
    ),
    db: Session = Depends(get_db),
):
    shop_filter = principal.shop_id if principal.role in {"staff", "manager"} else None
    return ReportingService.get_slot_occupancy_report(db, shop_id=shop_filter)


@router.get("/item-distribution")
def get_item_distribution(
    principal: Principal = Depends(
        require_roles(["manager", "district_officer", "admin", "auditor"])
    ),
    db: Session = Depends(get_db),
):
    shop_filter = principal.shop_id if principal.role == "manager" else None
    return ReportingService.get_item_distribution_report(db, shop_id=shop_filter)


@router.get("/audit-logs", response_model=List[AuditLogResponse])
def get_audit_logs(
    limit: int = Query(100, ge=1, le=500),
    action: Optional[str] = None,
    principal: Principal = Depends(require_roles(["admin", "auditor"])),
    db: Session = Depends(get_db),
):
    """Retrieve audit logs (admin/auditor only)."""
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action == action)
    return query.order_by(AuditLog.id.desc()).limit(limit).all()


@router.get("/export-csv")
def export_distribution_report_csv(
    principal: Principal = Depends(require_roles(["manager", "district_officer", "admin"])),
    db: Session = Depends(get_db),
):
    """Export distribution transactions to CSV with formula injection protection."""
    tx_query = db.query(DistributionTransaction)
    if principal.role == "manager" and principal.shop_id is not None:
        tx_query = tx_query.filter(DistributionTransaction.shop_id == principal.shop_id)
    txs = tx_query.order_by(DistributionTransaction.id.desc()).all()

    booking_refs = {
        b.id: b.booking_reference
        for b in db.query(Booking.id, Booking.booking_reference).all()
    }

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Transaction ID", "Booking Reference", "Shop ID", "Staff ID", "Items Handed Over", "Completed At (UTC)"])

    for tx in txs:
        writer.writerow(
            [
                sanitize_csv_cell(tx.id),
                sanitize_csv_cell(booking_refs.get(tx.booking_id, tx.booking_id)),
                sanitize_csv_cell(tx.shop_id or ""),
                sanitize_csv_cell(tx.staff_id or ""),
                sanitize_csv_cell(tx.items_summary),
                sanitize_csv_cell(tx.created_at.strftime("%Y-%m-%d %H:%M:%S") if tx.created_at else ""),
            ]
        )

    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="EXPORT_DISTRIBUTION_CSV",
        details=f"Exported {len(txs)} distribution rows.",
    )

    filename = f"distribution_report_{utc_now().strftime('%Y%m%d')}.csv"
    return Response(
        content=output.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
