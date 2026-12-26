import logging
from typing import Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import mask_identifier, utc_now
from app.models import Beneficiary, Notification

logger = logging.getLogger(__name__)


class NotificationService:
    @staticmethod
    def _send_sms_adapter(beneficiary_phone: str, message: str) -> tuple[str, Optional[str], Optional[str]]:
        """
        Provider-independent SMS adapter.
        NEVER claims 'SENT' when no external SMS provider is configured.
        Returns: (status, external_id, error_message)
        """
        if settings.SMS_PROVIDER == "twilio":
            if not settings.is_live_sms_configured:
                return ("NOT_CONFIGURED", None, "Twilio SMS credentials are missing in .env.")
            # Production HTTP call to Twilio REST API would execute here when configured
            logger.info("SMS provider 'twilio' configured; queued for external delivery.")
            return ("QUEUED", None, None)

        if settings.SMS_PROVIDER == "mock":
            # Clearly marked simulated delivery for testing only
            return ("QUEUED", f"sim-sms-{int(utc_now().timestamp())}", None)

        return ("NOT_CONFIGURED", None, "External SMS provider not configured (in-app mode only).")

    @staticmethod
    def send_notification(
        db: Session,
        beneficiary_id: int,
        title_en: str,
        title_ta: str,
        message_en: str,
        message_ta: str,
        notification_type: str = "BOOKING_CONFIRMED",
        event_key: Optional[str] = None,
        beneficiary_phone: Optional[str] = None,
        commit: bool = True,
    ) -> Notification:
        """
        Create an internal in-app notification record (always works offline).
        Pass commit=False when called inside a larger atomic database transaction.
        Never claims external SMS was sent unless a real provider confirms it.
        """
        if event_key:
            existing = db.query(Notification).filter(Notification.event_key == event_key).first()
            if existing:
                return existing

        notification = Notification(
            beneficiary_id=beneficiary_id,
            event_key=event_key,
            title_en=title_en,
            title_ta=title_ta,
            message_en=message_en,
            message_ta=message_ta,
            notification_type=notification_type,
            channel="in_app",
            status="DELIVERED",
            created_at=utc_now(),
            sent_at=utc_now(),
        )
        db.add(notification)

        # Optionally record SMS outbox entry if external SMS provider is selected
        if settings.SMS_PROVIDER in {"twilio", "mock"} and beneficiary_phone:
            sms_status, ext_id, err_msg = NotificationService._send_sms_adapter(
                beneficiary_phone, message_en
            )
            sms_key = f"{event_key}:sms" if event_key else None
            if not sms_key or not db.query(Notification).filter(Notification.event_key == sms_key).first():
                db.add(
                    Notification(
                        beneficiary_id=beneficiary_id,
                        event_key=sms_key,
                        title_en=title_en,
                        title_ta=title_ta,
                        message_en=message_en,
                        message_ta=message_ta,
                        notification_type=notification_type,
                        channel="sms",
                        status=sms_status,
                        external_id=ext_id,
                        error_message=err_msg,
                        created_at=utc_now(),
                        sent_at=utc_now() if sms_status == "SENT" else None,
                    )
                )

        if commit:
            db.commit()
            db.refresh(notification)
        return notification

    @staticmethod
    def notify_booking_confirmed(
        db: Session,
        beneficiary: Beneficiary,
        booking_ref: str,
        date: str,
        time: str,
        commit: bool = False,
    ) -> Notification:
        ref_masked = mask_identifier(booking_ref)
        title_en = f"Booking Confirmed ({ref_masked})"
        title_ta = f"முன்பதிவு உறுதி செய்யப்பட்டது ({ref_masked})"
        msg_en = (
            f"Your ration collection slot is confirmed for {date} at {time}. "
            f"Booking reference: {ref_masked}. Bring your ration card and one-time pickup code."
        )
        msg_ta = (
            f"உங்கள் ரேஷன் முன்பதிவு {date} அன்று {time} மணிக்கு உறுதி செய்யப்பட்டுள்ளது. "
            f"குறிப்பு எண்: {ref_masked}. கடைக்கு வரும்போது ரேஷன் அட்டை மற்றும் OTP குறியீட்டை கொண்டு வாருங்கள்."
        )
        return NotificationService.send_notification(
            db,
            beneficiary.id,
            title_en,
            title_ta,
            msg_en,
            msg_ta,
            notification_type="BOOKING_CONFIRMED",
            event_key=f"booking_confirmed:{booking_ref}",
            beneficiary_phone=beneficiary.phone_number,
            commit=commit,
        )

    @staticmethod
    def notify_booking_rescheduled(
        db: Session,
        beneficiary: Beneficiary,
        booking_ref: str,
        date: str,
        time: str,
        commit: bool = False,
    ) -> Notification:
        ref_masked = mask_identifier(booking_ref)
        title_en = f"Booking Rescheduled ({ref_masked})"
        title_ta = f"முன்பதிவு நேரம் மாற்றப்பட்டது ({ref_masked})"
        msg_en = f"Your booking {ref_masked} has been moved to {date} ({time})."
        msg_ta = f"உங்கள் முன்பதிவு {ref_masked} {date} ({time}) நேரத்திற்கு மாற்றப்பட்டுள்ளது."
        return NotificationService.send_notification(
            db,
            beneficiary.id,
            title_en,
            title_ta,
            msg_en,
            msg_ta,
            notification_type="BOOKING_UPDATED",
            event_key=f"booking_rescheduled:{booking_ref}:{date}:{time}",
            beneficiary_phone=beneficiary.phone_number,
            commit=commit,
        )

    @staticmethod
    def notify_handover_completed(
        db: Session,
        beneficiary: Beneficiary,
        booking_ref: str,
        items_summary: str,
        commit: bool = False,
    ) -> Notification:
        """
        SENT ONLY AFTER CONFIRMED PHYSICAL HANDOVER.
        Never sent at booking, verification, or preparation stages.
        """
        ref_masked = mask_identifier(booking_ref)
        title_en = f"Ration Collection Completed ({ref_masked})"
        title_ta = f"ரேஷன் விநியோகம் வெற்றிகரமாக முடிந்தது ({ref_masked})"
        msg_en = (
            f"Your ration collection has been recorded as completed. "
            f"Booking reference: {ref_masked}. Items: {items_summary}. Thank you."
        )
        msg_ta = (
            f"உங்கள் ரேஷன் பொருட்கள் வழங்கப்பட்டு பதிவு செய்யப்பட்டது. "
            f"குறிப்பு எண்: {ref_masked}. பொருட்கள்: {items_summary}. நன்றி."
        )
        return NotificationService.send_notification(
            db,
            beneficiary.id,
            title_en,
            title_ta,
            msg_en,
            msg_ta,
            notification_type="COLLECTION_COMPLETED",
            event_key=f"collection_completed:{booking_ref}",
            beneficiary_phone=beneficiary.phone_number,
            commit=commit,
        )

    @staticmethod
    def notify_booking_cancelled(
        db: Session,
        beneficiary: Beneficiary,
        booking_ref: str,
        reason: str,
        commit: bool = False,
    ) -> Notification:
        ref_masked = mask_identifier(booking_ref)
        title_en = f"Booking Cancelled ({ref_masked})"
        title_ta = f"முன்பதிவு ரத்து செய்யப்பட்டது ({ref_masked})"
        msg_en = f"Your booking {ref_masked} was cancelled. Reason: {reason}. Reserved items released."
        msg_ta = f"உங்கள் முன்பதிவு {ref_masked} ரத்து செய்யப்பட்டுள்ளது. காரணம்: {reason}."
        return NotificationService.send_notification(
            db,
            beneficiary.id,
            title_en,
            title_ta,
            msg_en,
            msg_ta,
            notification_type="BOOKING_CANCELLED",
            event_key=f"booking_cancelled:{booking_ref}",
            beneficiary_phone=beneficiary.phone_number,
            commit=commit,
        )
