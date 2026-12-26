from datetime import timedelta
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.permissions import (
    Principal,
    get_current_principal,
    log_security_event,
    require_roles,
)
from app.core.security import (
    ensure_utc,
    generate_session_token,
    hash_password,
    hash_secret_token,
    utc_now,
    verify_password,
)
from app.database import get_db
from app.models import AdminUser, AuthSession
from app.schemas import AdminCreate, AdminLogin, AdminResponse, TokenResponse

router = APIRouter(prefix="/admins", tags=["Administration & Staff"])


@router.post("/", response_model=AdminResponse, status_code=201)
def create_admin_user(
    data: AdminCreate,
    request: Request,
    principal: Principal = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    """
    Create a new staff or admin account (restricted to authenticated admins).
    For the very first administrator, use the CLI bootstrap script:
    `python -m app.bootstrap_admin`
    """
    username = data.username.strip().lower()
    email = data.email.strip().lower()

    if db.query(AdminUser).filter(AdminUser.username == username).first():
        raise HTTPException(status_code=400, detail="Username already exists.")
    if db.query(AdminUser).filter(AdminUser.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered.")

    user = AdminUser(
        username=username,
        email=email,
        full_name=data.full_name.strip(),
        role=data.role,
        shop_id=data.shop_id,
        password_hash=hash_password(data.password),
        created_at=utc_now(),
    )
    db.add(user)
    db.flush()

    log_security_event(
        db,
        actor_type=principal.actor_type,
        actor_id=str(principal.actor_id),
        action="CREATE_STAFF_USER",
        target_type="admin_user",
        target_id=str(user.id),
        details=f"Created user '{user.username}' with role '{user.role}' (shop_id={user.shop_id})",
        ip_address=request.client.host if request.client else None,
        commit=False,
    )
    db.commit()
    db.refresh(user)
    return user


@router.get("/", response_model=List[AdminResponse])
def list_admin_users(
    principal: Principal = Depends(require_roles(["admin", "auditor"])),
    db: Session = Depends(get_db),
):
    """List administrative and staff accounts (admin/auditor only)."""
    return db.query(AdminUser).order_by(AdminUser.id.asc()).all()


@router.post("/login", response_model=TokenResponse)
def login_admin(
    data: AdminLogin,
    request: Request,
    db: Session = Depends(get_db),
):
    """Authenticate staff/admin with lockout protection and server-side expiring session."""
    username = data.username.strip().lower()
    user = db.query(AdminUser).filter(AdminUser.username == username).first()
    client_ip = request.client.host if request.client else None

    if not user:
        log_security_event(
            db,
            actor_type="anonymous",
            actor_id=None,
            action="STAFF_LOGIN_FAILED",
            details=f"Unknown username '{username}'",
            ip_address=client_ip,
        )
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    locked_until = ensure_utc(user.locked_until)
    if locked_until and utc_now() < locked_until:
        raise HTTPException(
            status_code=429,
            detail="Account temporarily locked due to repeated failed attempts. Try again later.",
        )

    if not verify_password(data.password, user.password_hash):
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        if user.failed_login_attempts >= settings.MAX_LOGIN_ATTEMPTS:
            user.locked_until = utc_now() + timedelta(minutes=settings.LOGIN_LOCKOUT_MINUTES)
        log_security_event(
            db,
            actor_type="staff",
            actor_id=str(user.id),
            action="STAFF_LOGIN_FAILED",
            details=f"Invalid password for '{username}' (attempt {user.failed_login_attempts})",
            ip_address=client_ip,
            commit=False,
        )
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated.")

    # Reset lockout counter
    user.failed_login_attempts = 0
    user.locked_until = None

    plain_token = generate_session_token()
    expires_at = utc_now() + timedelta(hours=settings.SESSION_EXPIRY_HOURS)
    db.add(
        AuthSession(
            token_hash=hash_secret_token(plain_token),
            actor_type="staff",
            actor_id=user.id,
            role=user.role,
            shop_id=user.shop_id,
            expires_at=expires_at,
            is_revoked=False,
            created_at=utc_now(),
        )
    )
    log_security_event(
        db,
        actor_type="staff",
        actor_id=str(user.id),
        action="STAFF_LOGIN_SUCCESS",
        target_type="admin_user",
        target_id=str(user.id),
        details=f"Logged in with role '{user.role}'",
        ip_address=client_ip,
        commit=False,
    )
    db.commit()

    return {
        "access_token": plain_token,
        "token_type": "bearer",
        "expires_at": expires_at,
        "user": user,
    }


@router.post("/logout")
def logout_session(
    principal: Principal = Depends(get_current_principal),
    db: Session = Depends(get_db),
):
    """Revoke the current server-side authentication session."""
    if principal.session_id:
        sess = db.query(AuthSession).filter(AuthSession.id == principal.session_id).first()
        if sess:
            sess.is_revoked = True
            db.commit()
    return {"status": "ok", "message": "Signed out successfully."}
