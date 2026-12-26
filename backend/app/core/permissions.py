from dataclasses import dataclass
from typing import Iterable, Optional, Set

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import ensure_utc, hash_secret_token, utc_now
from app.database import get_db
from app.models import AdminUser, AuthSession, AuditLog, Beneficiary

bearer_scheme = HTTPBearer(auto_error=False)

# Role Definitions (Least Privilege)
ROLE_BENEFICIARY = "beneficiary"
ROLE_STAFF = "staff"
ROLE_MANAGER = "manager"
ROLE_DISTRICT_OFFICER = "district_officer"
ROLE_ADMIN = "admin"
ROLE_AUDITOR = "auditor"
ROLE_DEVELOPER = "developer"

ALL_STAFF_ROLES: Set[str] = {
    ROLE_STAFF,
    ROLE_MANAGER,
    ROLE_DISTRICT_OFFICER,
    ROLE_ADMIN,
    ROLE_AUDITOR,
    ROLE_DEVELOPER,
}

# Explicit permission matrix — deny by default
ROLE_PERMISSIONS = {
    ROLE_BENEFICIARY: {
        "beneficiary:read_self",
        "beneficiary:update_self",
        "booking:create_self",
        "booking:read_self",
        "booking:cancel_self",
        "booking:reschedule_self",
        "notification:read_self",
        "stock:read_public",
        "slot:read_public",
    },
    ROLE_STAFF: {
        "stock:read_public",
        "slot:read_public",
        "booking:read_shop",
        "booking:prepare_shop",
        "booking:verify_shop",
        "booking:pickup_shop",
        "dashboard:read_shop",
        "beneficiary:read_shop_minimal",
    },
    ROLE_MANAGER: {
        "stock:read_public",
        "stock:manage_shop",
        "slot:read_public",
        "slot:manage_shop",
        "booking:read_shop",
        "booking:prepare_shop",
        "booking:verify_shop",
        "booking:pickup_shop",
        "booking:cancel_shop",
        "booking:regenerate_otp_shop",
        "beneficiary:read_shop_minimal",
        "beneficiary:manage_shop",
        "dashboard:read_shop",
        "reports:read_shop",
        "reports:export_shop",
    },
    ROLE_DISTRICT_OFFICER: {
        "stock:read_public",
        "slot:read_public",
        "booking:read_all_masked",
        "beneficiary:read_all_masked",
        "dashboard:read_all",
        "reports:read_all",
        "reports:export_all",
    },
    # Note: System admin manages config, accounts, stock, and slots, but does NOT get unrestricted raw PII!
    ROLE_ADMIN: {
        "stock:read_public",
        "stock:manage_all",
        "slot:read_public",
        "slot:manage_all",
        "booking:read_all_masked",
        "booking:prepare_shop",
        "booking:verify_shop",
        "booking:pickup_shop",
        "booking:cancel_shop",
        "booking:regenerate_otp_shop",
        "beneficiary:read_all_masked",
        "beneficiary:manage_all",
        "admin:manage_users",
        "dashboard:read_all",
        "reports:read_all",
        "reports:export_all",
        "audit:read_masked",
        "system:manage",
    },
    ROLE_AUDITOR: {
        "stock:read_public",
        "slot:read_public",
        "dashboard:read_all",
        "reports:read_all",
        "audit:read_masked",
    },
    # Developer/support has NO default access to production beneficiary records
    ROLE_DEVELOPER: {
        "stock:read_public",
        "slot:read_public",
        "system:read_status",
    },
}


@dataclass
class Principal:
    actor_type: str  # "beneficiary" | "staff"
    actor_id: int
    role: str
    name: str
    shop_id: Optional[int] = None
    session_id: Optional[int] = None

    def has_permission(self, perm: str) -> bool:
        return perm in ROLE_PERMISSIONS.get(self.role, set())

    def is_staff_role(self) -> bool:
        return self.actor_type == "staff" and self.role in ALL_STAFF_ROLES


def log_security_event(
    db: Session,
    actor_type: str,
    actor_id: Optional[str],
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    details: Optional[str] = None,
    ip_address: Optional[str] = None,
    commit: bool = True,
) -> None:
    entry = AuditLog(
        actor_type=actor_type,
        actor_id=str(actor_id) if actor_id is not None else None,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        details=details,
        ip_address=ip_address,
        created_at=utc_now(),
    )
    db.add(entry)
    if commit:
        db.commit()


def _resolve_principal_from_token(token: str, db: Session) -> Optional[Principal]:
    token_hash = hash_secret_token(token)
    session = (
        db.query(AuthSession)
        .filter(AuthSession.token_hash == token_hash, AuthSession.is_revoked == False)
        .first()
    )
    if not session:
        return None

    exp = ensure_utc(session.expires_at)
    if exp is None or utc_now() > exp:
        session.is_revoked = True
        db.commit()
        return None

    if session.actor_type == "beneficiary":
        ben = db.query(Beneficiary).filter(Beneficiary.id == session.actor_id, Beneficiary.is_active == True).first()
        if not ben:
            return None
        return Principal(
            actor_type="beneficiary",
            actor_id=ben.id,
            role=ROLE_BENEFICIARY,
            name=ben.name,
            shop_id=None,
            session_id=session.id,
        )

    if session.actor_type == "staff":
        staff = db.query(AdminUser).filter(AdminUser.id == session.actor_id, AdminUser.is_active == True).first()
        if not staff:
            return None
        return Principal(
            actor_type="staff",
            actor_id=staff.id,
            role=staff.role,
            name=staff.full_name,
            shop_id=staff.shop_id,
            session_id=session.id,
        )

    return None


def get_optional_principal(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[Principal]:
    if not credentials or not credentials.credentials:
        return None
    return _resolve_principal_from_token(credentials.credentials, db)


def get_current_principal(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Principal:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
        )
    principal = _resolve_principal_from_token(credentials.credentials, db)
    if not principal:
        log_security_event(
            db,
            actor_type="anonymous",
            actor_id=None,
            action="AUTH_INVALID_TOKEN",
            details=f"Rejected invalid or expired token on {request.url.path}",
            ip_address=request.client.host if request.client else None,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid. Please sign in again.",
        )
    return principal


def require_roles(allowed_roles: Iterable[str]):
    allowed = set(allowed_roles)

    def _checker(
        request: Request,
        principal: Principal = Depends(get_current_principal),
        db: Session = Depends(get_db),
    ) -> Principal:
        if principal.role not in allowed:
            log_security_event(
                db,
                actor_type=principal.actor_type,
                actor_id=str(principal.actor_id),
                action="AUTH_FORBIDDEN",
                details=f"Role '{principal.role}' denied on {request.method} {request.url.path}",
                ip_address=request.client.host if request.client else None,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: insufficient permissions for this operation.",
            )
        return principal

    return _checker


def require_permission(permission: str):
    def _checker(
        request: Request,
        principal: Principal = Depends(get_current_principal),
        db: Session = Depends(get_db),
    ) -> Principal:
        if not principal.has_permission(permission):
            log_security_event(
                db,
                actor_type=principal.actor_type,
                actor_id=str(principal.actor_id),
                action="AUTH_FORBIDDEN",
                details=f"Missing permission '{permission}' on {request.method} {request.url.path}",
                ip_address=request.client.host if request.client else None,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: you do not have permission for this action.",
            )
        return principal

    return _checker


def assert_shop_scope(principal: Principal, target_shop_id: Optional[int], db: Session, resource: str = "record") -> None:
    """Enforce shop-level scope for shop_staff and shop_manager accounts."""
    if principal.role in {ROLE_STAFF, ROLE_MANAGER}:
        if principal.shop_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: your account is not assigned to any shop.",
            )
        if target_shop_id is not None and principal.shop_id != target_shop_id:
            log_security_event(
                db,
                actor_type=principal.actor_type,
                actor_id=str(principal.actor_id),
                action="SHOP_SCOPE_DENIED",
                details=f"Staff shop #{principal.shop_id} attempted to access {resource} in shop #{target_shop_id}",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: this {resource} belongs to a different distribution shop.",
            )


def assert_beneficiary_owner_or_staff(principal: Principal, beneficiary_id: int, db: Session) -> None:
    """Prevent IDOR/BOLA: beneficiaries can only access their own records."""
    if principal.actor_type == "beneficiary":
        if principal.actor_id != beneficiary_id:
            log_security_event(
                db,
                actor_type="beneficiary",
                actor_id=str(principal.actor_id),
                action="IDOR_BLOCKED",
                target_type="beneficiary",
                target_id=str(beneficiary_id),
                details="Beneficiary attempted to access another beneficiary's record.",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: you may only access your own records.",
            )
        return

    if not principal.is_staff_role():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
