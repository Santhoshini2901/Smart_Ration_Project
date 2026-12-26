from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.permissions import Principal, get_current_principal
from app.database import get_db
from app.models import Notification
from app.schemas import NotificationResponse

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("/", response_model=List[NotificationResponse])
def list_notifications(
    beneficiary_id: Optional[int] = None,
    limit: int = Query(50, ge=1, le=100),
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Retrieve notifications scoped by authenticated user."""
    query = db.query(Notification)
    if principal.actor_type == "beneficiary":
        if beneficiary_id is not None and beneficiary_id != principal.actor_id:
            raise HTTPException(status_code=403, detail="Access denied: cannot view another beneficiary's notifications.")
        query = query.filter(Notification.beneficiary_id == principal.actor_id)
    elif principal.role in {"manager", "admin"}:
        if beneficiary_id is not None:
            query = query.filter(Notification.beneficiary_id == beneficiary_id)
    else:
        raise HTTPException(status_code=403, detail="Insufficient permissions to list notifications.")

    return query.order_by(Notification.id.desc()).limit(limit).all()


@router.patch("/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Mark an in-app notification as read (owner or admin/manager only)."""
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found.")

    if principal.actor_type == "beneficiary" and notif.beneficiary_id != principal.actor_id:
        raise HTTPException(status_code=403, detail="Access denied.")
    if principal.actor_type == "staff" and principal.role not in {"manager", "admin"}:
        raise HTTPException(status_code=403, detail="Access denied.")

    notif.is_read = True
    db.commit()
    return {"status": "ok", "message": "Marked as read"}
