from datetime import timedelta
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.permissions import log_security_event
from app.core.security import (
    ensure_utc,
    generate_collection_otp,
    hash_collection_otp,
    utc_now,
    verify_collection_otp,
)
from app.models import Booking


class VerificationService:
    @staticmethod
    def create_collection_otp(db: Session, booking: Booking, commit: bool = True) -> str:
        """
        Generate unpredictable collection OTP, store SHA-256 hash & expiry, return plain OTP once.
        Pass commit=False when called inside a larger atomic transaction.
        """
        plain_otp = generate_collection_otp()
        booking.pickup_otp_hash = hash_collection_otp(plain_otp)
        booking.pickup_otp_expires_at = utc_now() + timedelta(minutes=settings.OTP_EXPIRY_MINUTES)
        booking.pickup_otp_attempts = 0
        booking.pickup_otp_used = False
        booking.verification_status = "UNVERIFIED"
        if commit:
            db.commit()
        return plain_otp

    @staticmethod
    def verify_booking_otp(
        db: Session,
        booking: Booking,
        plain_otp: str,
        actor_id: Optional[int] = None,
    ) -> bool:
        """
        Verify collection OTP. Enforces single-use, expiry, attempt limits, and constant-time check.
        """
        if booking.status in ["COMPLETED", "CANCELLED"]:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot verify booking in '{booking.status}' state.",
            )

        if booking.pickup_otp_used or booking.verification_status == "VERIFIED":
            raise HTTPException(
                status_code=400,
                detail="This pickup verification code has already been used.",
            )

        if not booking.pickup_otp_hash or not booking.pickup_otp_expires_at:
            raise HTTPException(
                status_code=400,
                detail="No pickup authorization code generated for this booking.",
            )

        if booking.pickup_otp_attempts >= settings.MAX_OTP_ATTEMPTS:
            booking.verification_status = "FAILED"
            log_security_event(
                db,
                actor_type="staff",
                actor_id=str(actor_id) if actor_id else None,
                action="OTP_LOCKED_OUT",
                target_type="booking",
                target_id=str(booking.id),
                details=f"Max OTP attempts exceeded for {booking.booking_reference}",
                commit=False,
            )
            db.commit()
            raise HTTPException(
                status_code=403,
                detail="Maximum verification attempts exceeded. Please request a new pickup code.",
            )

        expires_at = ensure_utc(booking.pickup_otp_expires_at)
        if expires_at is None or utc_now() > expires_at:
            booking.verification_status = "FAILED"
            log_security_event(
                db,
                actor_type="staff",
                actor_id=str(actor_id) if actor_id else None,
                action="OTP_EXPIRED",
                target_type="booking",
                target_id=str(booking.id),
                details=f"Expired OTP attempted for {booking.booking_reference}",
                commit=False,
            )
            db.commit()
            raise HTTPException(
                status_code=400,
                detail="Pickup OTP has expired. Please request a new collection code.",
            )

        booking.pickup_otp_attempts += 1
        is_valid = verify_collection_otp(plain_otp, booking.pickup_otp_hash)

        if not is_valid:
            remaining = max(0, settings.MAX_OTP_ATTEMPTS - booking.pickup_otp_attempts)
            if remaining == 0:
                booking.verification_status = "FAILED"
            log_security_event(
                db,
                actor_type="staff",
                actor_id=str(actor_id) if actor_id else None,
                action="OTP_VERIFICATION_FAILED",
                target_type="booking",
                target_id=str(booking.id),
                details=f"Invalid OTP for {booking.booking_reference} ({remaining} remaining)",
                commit=False,
            )
            db.commit()
            raise HTTPException(
                status_code=400,
                detail=f"Invalid collection code. {remaining} attempt(s) remaining.",
            )

        # Success: mark single-use code consumed and booking verified
        booking.verification_status = "VERIFIED"
        booking.pickup_otp_used = True
        log_security_event(
            db,
            actor_type="staff",
            actor_id=str(actor_id) if actor_id else None,
            action="OTP_VERIFICATION_SUCCESS",
            target_type="booking",
            target_id=str(booking.id),
            details=f"Identity verified for {booking.booking_reference}",
            commit=False,
        )
        db.commit()
        return True
