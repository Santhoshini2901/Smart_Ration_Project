from datetime import timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.permissions import (
    ROLE_ADMIN,
    ROLE_MANAGER,
    Principal,
    assert_beneficiary_owner_or_staff,
    get_current_principal,
    get_optional_principal,
    log_security_event,
    require_roles,
)
from app.core.security import (
    generate_session_token,
    hash_secret_token,
    mask_address,
    mask_identifier,
    mask_phone,
    utc_now,
)
from app.database import get_db
from app.models import AuthSession, Beneficiary, Booking, Notification
from app.schemas import (
    BeneficiaryCreate,
    BeneficiaryLoginRequest,
    BeneficiaryResponse,
    BeneficiaryUpdate,
    NotificationResponse,
)

router = APIRouter(prefix="/beneficiaries", tags=["Beneficiaries"])


def _serialize_beneficiary(b: Beneficiary, masked: bool = True) -> dict:
    return {
        "id": b.id,
        "name": b.name,
        "ration_card_number": mask_identifier(b.ration_card_number) if masked else b.ration_card_number,
        "phone_number": mask_phone(b.phone_number) if masked else b.phone_number,
        "address": mask_address(b.address) if masked else b.address,
        "language_preference": b.language_preference,
        "home_shop_id": b.home_shop_id,
        "is_active": b.is_active,
        "created_at": b.created_at,
    }


@router.post("/", response_model=BeneficiaryResponse, status_code=201)
def create_beneficiary(
    data: BeneficiaryCreate,
    request: Request,
    principal: Optional[Principal] = Depends(get_optional_principal),
    db: Session = Depends(get_db),
):
    """
    Register a new ration card beneficiary.
    Self-registration is allowed only when ALLOW_SELF_REGISTRATION is enabled;
    otherwise requires manager/admin.
    """
    if not settings.ALLOW_SELF_REGISTRATION:
        if not principal or principal.role not in {ROLE_ADMIN, ROLE_MANAGER}:
            raise HTTPException(
                status_code=403,
                detail="Public registration is disabled. Contact shop administrator.",
            )

    card_clean = data.ration_card_number.strip().upper()
    existing = db.query(Beneficiary).filter(Beneficiary.ration_card_number == card_clean).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Beneficiary with ration card '{mask_identifier(card_clean)}' is already registered.",
        )

    beneficiary = Beneficiary(
        name=data.name.strip(),
        ration_card_number=card_clean,
        phone_number=data.phone_number.strip(),
        address=data.address.strip() if data.address else None,
        language_preference=data.language_preference,
        home_shop_id=data.home_shop_id,
        created_at=utc_now(),
        updated_at=utc_now(),
    )
    db.add(beneficiary)
    db.flush()

    log_security_event(
        db,
        actor_type=principal.actor_type if principal else "beneficiary",
        actor_id=str(principal.actor_id if principal else beneficiary.id),
        action="REGISTER_BENEFICIARY",
        target_type="beneficiary",
        target_id=str(beneficiary.id),
        details=f"Registered card {mask_identifier(card_clean)}",
        ip_address=request.client.host if request.client else None,
        commit=False,
    )
    db.commit()
    db.refresh(beneficiary)
    # Return masked identifier in response for privacy hygiene
    return _serialize_beneficiary(beneficiary, masked=True)


@router.get("/", response_model=List[BeneficiaryResponse])
def list_beneficiaries(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    principal: Principal = Depends(
        require_roles(["staff", "manager", "district_officer", "admin"])
    ),
    db: Session = Depends(get_db),
):
    """
    List beneficiaries with strict least-privilege masking and shop scoping.
    Full ration card numbers, phone numbers, and street addresses are NEVER returned in list views.
    """
    query = db.query(Beneficiary)
    if principal.role in {"staff", "manager"} and principal.shop_id is not None:
        query = query.filter(
            (Beneficiary.home_shop_id == principal.shop_id) | (Beneficiary.home_shop_id.is_(None))
        )
    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            (Beneficiary.name.ilike(s)) | (Beneficiary.ration_card_number.ilike(s))
        )
    rows = query.order_by(Beneficiary.id.asc()).offset(skip).limit(limit).all()
    return [_serialize_beneficiary(b, masked=True) for b in rows]


@router.get("/{beneficiary_id}", response_model=BeneficiaryResponse)
def get_beneficiary(
    beneficiary_id: int,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Retrieve beneficiary profile with IDOR protection and field masking."""
    assert_beneficiary_owner_or_staff(principal, beneficiary_id, db)

    if principal.role in {"developer", "auditor"}:
        raise HTTPException(status_code=403, detail="Access denied: role cannot view beneficiary profiles.")

    beneficiary = db.query(Beneficiary).filter(Beneficiary.id == beneficiary_id).first()
    if not beneficiary:
        raise HTTPException(status_code=404, detail="Beneficiary not found")

    # Even owners see masked fields on general profile endpoints if desired; return masked for staff
    is_masked = principal.actor_type != "beneficiary"
    return _serialize_beneficiary(beneficiary, masked=is_masked)


@router.patch("/{beneficiary_id}", response_model=BeneficiaryResponse)
def update_beneficiary(
    beneficiary_id: int,
    data: BeneficiaryUpdate,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Update permitted beneficiary profile fields."""
    assert_beneficiary_owner_or_staff(principal, beneficiary_id, db)
    if principal.actor_type == "staff" and principal.role not in {"manager", "admin"}:
        raise HTTPException(status_code=403, detail="Insufficient permissions to modify beneficiary.")

    beneficiary = db.query(Beneficiary).filter(Beneficiary.id == beneficiary_id).first()
    if not beneficiary:
        raise HTTPException(status_code=404, detail="Beneficiary not found")

    if data.name is not None:
        beneficiary.name = data.name.strip()
    if data.phone_number is not None:
        beneficiary.phone_number = data.phone_number.strip()
    if data.address is not None:
        beneficiary.address = data.address.strip()
    if data.language_preference is not None:
        beneficiary.language_preference = data.language_preference
    if data.home_shop_id is not None and principal.role in {"manager", "admin"}:
        beneficiary.home_shop_id = data.home_shop_id
    if data.is_active is not None and principal.role in {"manager", "admin"}:
        beneficiary.is_active = data.is_active

    beneficiary.updated_at = utc_now()
    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="UPDATE_BENEFICIARY",
        target_type="beneficiary",
        target_id=str(beneficiary.id),
        details="Updated beneficiary profile fields.",
        commit=False,
    )
    db.commit()
    db.refresh(beneficiary)
    return _serialize_beneficiary(beneficiary, masked=principal.actor_type != "beneficiary")


@router.post("/login")
def beneficiary_login(
    data: BeneficiaryLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Authenticate beneficiary and issue a server-side expiring bearer session token."""
    card = data.ration_card_number.strip().upper()
    phone = data.phone_number.strip()

    beneficiary = (
        db.query(Beneficiary)
        .filter(
            Beneficiary.ration_card_number == card,
            Beneficiary.phone_number == phone,
        )
        .first()
    )

    if not beneficiary:
        log_security_event(
            db,
            actor_type="beneficiary",
            actor_id=None,
            action="BENEFICIARY_LOGIN_FAILED",
            details=f"Invalid login for masked card {mask_identifier(card)}",
            ip_address=request.client.host if request.client else None,
        )
        raise HTTPException(
            status_code=401,
            detail="Invalid ration card number or phone number combination.",
        )
    if not beneficiary.is_active:
        raise HTTPException(status_code=403, detail="Beneficiary account is currently deactivated.")

    plain_token = generate_session_token()
    expires_at = utc_now() + timedelta(hours=settings.SESSION_EXPIRY_HOURS)
    db.add(
        AuthSession(
            token_hash=hash_secret_token(plain_token),
            actor_type="beneficiary",
            actor_id=beneficiary.id,
            role="beneficiary",
            shop_id=None,
            expires_at=expires_at,
            is_revoked=False,
            created_at=utc_now(),
        )
    )
    log_security_event(
        db,
        actor_type="beneficiary",
        actor_id=str(beneficiary.id),
        action="BENEFICIARY_LOGIN_SUCCESS",
        target_type="beneficiary",
        target_id=str(beneficiary.id),
        ip_address=request.client.host if request.client else None,
        commit=False,
    )
    db.commit()

    return {
        "token": plain_token,
        "expires_at": expires_at.isoformat(),
        "beneficiary": {
            "id": beneficiary.id,
            "name": beneficiary.name,
            "ration_card_number": mask_identifier(beneficiary.ration_card_number),
            "masked_card": mask_identifier(beneficiary.ration_card_number),
            "phone_number": mask_phone(beneficiary.phone_number),
            "masked_phone": mask_phone(beneficiary.phone_number),
            "language_preference": beneficiary.language_preference,
            "home_shop_id": beneficiary.home_shop_id,
            "address": mask_address(beneficiary.address),
        },
    }


@router.get("/{beneficiary_id}/bookings")
def get_beneficiary_bookings(
    beneficiary_id: int,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Get bookings for a beneficiary (strictly enforces owner or authorized staff)."""
    assert_beneficiary_owner_or_staff(principal, beneficiary_id, db)
    if principal.role in {"developer", "auditor"}:
        raise HTTPException(status_code=403, detail="Access denied.")

    bookings = (
        db.query(Booking)
        .filter(Booking.beneficiary_id == beneficiary_id)
        .order_by(Booking.id.desc())
        .all()
    )

    result = []
    for b in bookings:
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
        result.append(
            {
                "id": b.id,
                "booking_reference": b.booking_reference,
                "beneficiary_id": b.beneficiary_id,
                "beneficiary_name": b.beneficiary.name if b.beneficiary else None,
                "slot_id": b.slot_id,
                "shop_id": b.slot.shop_id if b.slot else None,
                "shop_name": b.slot.shop.name if (b.slot and b.slot.shop) else None,
                "collection_date": b.slot.collection_date if b.slot else None,
                "slot_time": f"{b.slot.start_time} - {b.slot.end_time}" if b.slot else None,
                "status": b.status,
                "verification_status": b.verification_status,
                "preparation_status": b.preparation_status,
                "items": items,
                "cancellation_reason": b.cancellation_reason,
                "pickup_completed_at": b.pickup_completed_at,
                "created_at": b.created_at,
            }
        )
    return result


@router.get("/{beneficiary_id}/notifications", response_model=List[NotificationResponse])
def get_beneficiary_notifications(
    beneficiary_id: int,
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Get in-app notifications for a beneficiary (strictly enforces owner or admin/manager)."""
    assert_beneficiary_owner_or_staff(principal, beneficiary_id, db)
    if principal.role in {"developer", "auditor", "staff"}:
        raise HTTPException(status_code=403, detail="Access denied.")

    return (
        db.query(Notification)
        .filter(Notification.beneficiary_id == beneficiary_id)
        .order_by(Notification.id.desc())
        .all()
    )
