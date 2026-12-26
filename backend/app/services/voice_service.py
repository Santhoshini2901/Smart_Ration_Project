import json
import secrets
from datetime import timedelta
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import ensure_utc, mask_identifier, utc_now
from app.models import AuditLog, Beneficiary, Booking, RationItem, Slot, VoiceSession
from app.schemas import BookingCreate, BookingItemRequest
from app.services.booking_service import BookingService


class VoiceService:
    @staticmethod
    def initialize_session(
        db: Session,
        caller_phone: Optional[str] = None,
        call_sid: Optional[str] = None,
        language: str = "ta",
    ) -> VoiceSession:
        """
        Create a short-lived unverified voice session.
        Caller ID alone NEVER marks a session as verified!
        """
        if call_sid:
            existing = db.query(VoiceSession).filter(VoiceSession.call_sid == call_sid).first()
            if existing and existing.is_active:
                return existing

        lang = language if language in ["ta", "en"] else "ta"
        welcome = (
            "வணக்கம்! ஸ்மார்ட் ரேஷன் உதவி மையத்திற்கு வரவேற்கிறோம். பொருட்கள் இருப்பு, நேர இடைவெளி, அல்லது முன்பதிவு பற்றி கேட்கலாம். (இது உள்ளூர் சிமுலேட்டர்)."
            if lang == "ta"
            else "Welcome to Smart Ration Voice Assistance! You can ask for stock availability, open slots, or request a booking. (Local simulator mode)."
        )

        session = VoiceSession(
            session_token=secrets.token_urlsafe(24),
            call_sid=call_sid,
            caller_phone=caller_phone.strip() if caller_phone else None,
            beneficiary_id=None,
            is_verified=False,  # Never trust caller ID alone
            language=lang,
            current_intent="GREETING",
            state="AWAITING_INPUT",
            last_prompt_text=welcome,
            is_active=True,
            expires_at=utc_now() + timedelta(minutes=settings.VOICE_SESSION_EXPIRY_MINUTES),
            created_at=utc_now(),
            updated_at=utc_now(),
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        return session

    @staticmethod
    def verify_session_beneficiary(
        db: Session,
        session_token: str,
        ration_card_number: str,
        phone_number: str,
    ) -> Dict[str, Any]:
        """Verify caller identity using ration card number + registered phone number."""
        session = db.query(VoiceSession).filter(VoiceSession.session_token == session_token).first()
        if not session:
            session = VoiceService.initialize_session(db)

        card = ration_card_number.strip().upper()
        phone = phone_number.strip()
        beneficiary = (
            db.query(Beneficiary)
            .filter(
                Beneficiary.ration_card_number == card,
                Beneficiary.phone_number == phone,
                Beneficiary.is_active == True,
            )
            .first()
        )
        lang = session.language

        if not beneficiary:
            db.add(
                AuditLog(
                    actor_type="voice",
                    action="VOICE_VERIFY_FAILED",
                    details=f"Failed voice identity verification for masked card {mask_identifier(card)}",
                    created_at=utc_now(),
                )
            )
            db.commit()
            msg = (
                "மன்னிக்கவும், ரேஷன் அட்டை எண் அல்லது தொலைபேசி எண் பொருந்தவில்லை. மீண்டும் முயற்சிக்கவும்."
                if lang == "ta"
                else "Sorry, the ration card number and phone number did not match. Please try again."
            )
            return {
                "verified": False,
                "session_token": session.session_token,
                "language": lang,
                "message": msg,
            }

        session.beneficiary_id = beneficiary.id
        session.is_verified = True
        session.state = "AWAITING_INPUT"
        db.add(
            AuditLog(
                actor_type="voice",
                actor_id=str(beneficiary.id),
                action="VOICE_VERIFY_SUCCESS",
                target_type="beneficiary",
                target_id=str(beneficiary.id),
                details="Beneficiary verified for voice session.",
                created_at=utc_now(),
            )
        )
        db.commit()
        msg = (
            f"வணக்கம் {beneficiary.name}! உங்கள் அடையாளம் உறுதி செய்யப்பட்டது. இப்போது முன்பதிவு அல்லது உங்கள் முன்பதிவு நிலையை கேட்கலாம்."
            if lang == "ta"
            else f"Thank you, {beneficiary.name}. Your identity is verified for this session. You may now check your booking or request a reservation."
        )
        return {
            "verified": True,
            "session_token": session.session_token,
            "language": lang,
            "beneficiary_name": beneficiary.name,
            "masked_card": mask_identifier(beneficiary.ration_card_number),
            "message": msg,
        }

    @staticmethod
    def _respond(
        db: Session,
        session: VoiceSession,
        speech: str,
        intent: str,
        state: str = "AWAITING_INPUT",
        action_taken: Optional[str] = None,
        booking_reference: Optional[str] = None,
        data: Optional[Any] = None,
    ) -> Dict[str, Any]:
        session.current_intent = intent
        session.state = state
        session.last_prompt_text = speech
        session.updated_at = utc_now()
        db.commit()
        return {
            "session_token": session.session_token,
            "language": session.language,
            "assistant_speech": speech,
            "detected_intent": intent,
            "state": state,
            "is_verified": bool(session.is_verified and session.beneficiary_id),
            "action_taken": action_taken,
            "booking_reference": booking_reference,
            "data": data,
        }

    @staticmethod
    def process_utterance(
        db: Session,
        session_token: str,
        transcript: str,
        override_lang: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Process Tamil or English utterance with strict safety boundaries:
        - NEVER reads another beneficiary's data to an unverified caller.
        - NEVER books for a fallback/default beneficiary.
        - Requires explicit confirmation before executing a booking or cancellation.
        """
        session = db.query(VoiceSession).filter(VoiceSession.session_token == session_token).first()
        if not session:
            session = VoiceService.initialize_session(db, language=override_lang or "ta")

        # Expire stale sessions automatically
        exp = ensure_utc(session.expires_at)
        if exp and utc_now() > exp:
            session.is_active = False
            session.is_verified = False
            session.beneficiary_id = None
            session.pending_action_json = None
            db.commit()
            new_session = VoiceService.initialize_session(db, language=override_lang or session.language)
            msg = (
                "பாதுகாப்பிற்காக உங்கள் அமர்வு காலாவதியானது. புதிய அமர்வு தொடங்கப்பட்டது."
                if new_session.language == "ta"
                else "Your voice session expired for security. A new session has started."
            )
            return VoiceService._respond(db, new_session, msg, "SESSION_EXPIRED")

        if override_lang and override_lang in ["ta", "en"]:
            session.language = override_lang

        lang = session.language
        text = (transcript or "").lower().strip()

        if not text:
            msg = (
                "உங்கள் குரல் தெளிவாக கேட்கவில்லை. மீண்டும் சொல்லவும் அல்லது தட்டச்சு செய்யவும்."
                if lang == "ta"
                else "I did not catch that. Please repeat or type your request."
            )
            return VoiceService._respond(db, session, msg, "UNKNOWN_INTENT", state=session.state)

        # 0. Repeat last prompt
        if any(w in text for w in ["repeat", "again", "மீண்டும்", "திரும்ப"]):
            fallback = (
                "பொருட்கள் இருப்பு, நேர இடைவெளி, அல்லது முன்பதிவு பற்றி கேட்கலாம்."
                if lang == "ta"
                else "You can ask about stock availability, available slots, or booking."
            )
            return VoiceService._respond(db, session, session.last_prompt_text or fallback, "REPEAT_PROMPT", state=session.state)

        # 0b. Handle confirmation state for pending booking / cancellation
        if session.state == "AWAITING_CONFIRMATION" and session.pending_action_json:
            if any(w in text for w in ["yes", "confirm", "ok", "ஆம்", "சரி", "உறுதி"]):
                pending = json.loads(session.pending_action_json)
                session.pending_action_json = None

                if pending.get("type") == "CREATE_BOOKING" and session.is_verified and session.beneficiary_id:
                    try:
                        booking_create = BookingCreate(
                            beneficiary_id=session.beneficiary_id,
                            slot_id=pending["slot_id"],
                            items=[
                                BookingItemRequest(
                                    ration_item_id=pending["item_id"],
                                    requested_quantity=pending["quantity"],
                                )
                            ],
                            idempotency_key=f"voice-{session.session_token}-{pending['slot_id']}-{pending['item_id']}",
                        )
                        booking, _otp = BookingService.create_booking(
                            db, booking_create, actor_type="voice", actor_id=session.beneficiary_id
                        )
                        ref_masked = mask_identifier(booking.booking_reference)
                        speech = (
                            f"உங்கள் முன்பதிவு உறுதி செய்யப்பட்டது! குறிப்பு எண் {ref_masked}. "
                            f"நாள்: {pending['date']}, நேரம்: {pending['time']}. "
                            "பாதுகாப்பிற்காக OTP குறியீட்டை உங்கள் இணையதள கணக்கில் பார்த்து கடைக்கு கொண்டு வாருங்கள்."
                            if lang == "ta"
                            else (
                                f"Your booking is confirmed! Reference ending {ref_masked}. "
                                f"Date: {pending['date']}, Time: {pending['time']}. "
                                "Please check your portal notifications for your single-use pickup code."
                            )
                        )
                        return VoiceService._respond(
                            db,
                            session,
                            speech,
                            "RATION_REQUEST",
                            state="COMPLETED",
                            action_taken="BOOKING_CONFIRMED",
                            booking_reference=booking.booking_reference,
                        )
                    except Exception as exc:
                        err_msg = (
                            "மன்னிக்கவும், முன்பதிவை உறுதி செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்."
                            if lang == "ta"
                            else f"Could not confirm booking: {getattr(exc, 'detail', str(exc))}"
                        )
                        return VoiceService._respond(db, session, err_msg, "RATION_REQUEST")

            if any(w in text for w in ["no", "cancel", "stop", "வேண்டாம்", "ரத்து"]):
                session.pending_action_json = None
                msg = (
                    "சரி, முன்பதிவு செய்யப்படவில்லை. வேறு எவ்வாறு உதவலாம்?"
                    if lang == "ta"
                    else "Okay, no booking was created. How else can I help you?"
                )
                return VoiceService._respond(db, session, msg, "CANCEL_PENDING")

            msg = (
                "முன்பதிவை உறுதி செய்ய 'ஆம்' என்றும், வேண்டாம் எனில் 'வேண்டாம்' என்றும் சொல்லவும்."
                if lang == "ta"
                else "Please say 'yes' to confirm this booking, or 'no' to cancel."
            )
            return VoiceService._respond(db, session, msg, "AWAITING_CONFIRMATION", state="AWAITING_CONFIRMATION")

        # 1. Language switch
        if "tamil" in text or "தமிழ்" in text or text == "1":
            session.language = "ta"
            return VoiceService._respond(
                db,
                session,
                "வணக்கம்! ஸ்மார்ட் ரேஷன் உதவி மையத்திற்கு வரவேற்கிறோம். பொருட்கள் இருப்பு, காலியிடங்கள், அல்லது முன்பதிவு பற்றி கேட்கலாம்.",
                "SELECT_LANGUAGE",
            )
        if "english" in text or text == "2":
            session.language = "en"
            return VoiceService._respond(
                db,
                session,
                "Welcome to Smart Ration Voice Assistance! You can ask about available stock, open slots, or request a booking.",
                "SELECT_LANGUAGE",
            )

        # 2. Human Assistance / Help
        if any(w in text for w in ["help", "support", "operator", "human", "உதவி", "ஆலோசனை"]):
            phone_note = (
                f" Configured helpline: {settings.verified_service_phone}."
                if settings.verified_service_phone
                else " Please visit your Fair Price Shop desk for in-person assistance."
            )
            speech = (
                f"பொருட்கள் இருப்பு, கிடைக்கும் நேரங்கள், அல்லது முன்பதிவு செய்ய கேட்கலாம்.{phone_note}"
                if lang == "ta"
                else f"You can ask for 'available stock', 'slots', 'my booking', or 'book ration'.{phone_note}"
            )
            return VoiceService._respond(db, session, speech, "HUMAN_ASSISTANCE")

        # 3. Check public ration stock
        if any(w in text for w in ["stock", "items", "available", "rice", "sugar", "wheat", "dal", "இருப்பு", "பொருட்கள்", "அரிசி", "சர்க்கரை", "கோதுமை", "பருப்பு"]):
            items = db.query(RationItem).filter(RationItem.is_active == True).all()
            if not items:
                speech = (
                    "தற்போது ரேஷன் பொருட்கள் இருப்பு பற்றிய தகவல் இல்லை."
                    if lang == "ta"
                    else "No active ration items are currently listed."
                )
                return VoiceService._respond(db, session, speech, "CHECK_STOCK")

            if lang == "ta":
                items_desc = ", ".join([f"{i.name} {i.available_stock} {i.unit}" for i in items])
                speech = f"தற்போது கிடைக்கும் பொருட்கள்: {items_desc}. முன்பதிவு செய்ய 'முன்பதிவு செய்' என்று சொல்லுங்கள்."
            else:
                items_desc = ", ".join([f"{i.name} ({i.available_stock} {i.unit})" for i in items])
                speech = f"Currently available ration items: {items_desc}. Say 'Book ration' to start a reservation."

            return VoiceService._respond(
                db,
                session,
                speech,
                "CHECK_STOCK",
                data=[{"name": i.name, "available": i.available_stock, "unit": i.unit} for i in items],
            )

        # 4. Find available slots
        if any(w in text for w in ["slot", "time", "date", "நேரம்", "தேதி", "எப்போது", "காலியிடம்"]):
            slots = (
                db.query(Slot)
                .filter(Slot.is_active == True, Slot.confirmed_bookings_count < Slot.capacity)
                .order_by(Slot.collection_date.asc(), Slot.start_time.asc())
                .limit(3)
                .all()
            )
            if not slots:
                speech = (
                    "மன்னிக்கவும், தற்போது காலியிடங்கள் இல்லை."
                    if lang == "ta"
                    else "Sorry, no collection slots are currently available."
                )
                return VoiceService._respond(db, session, speech, "FIND_AVAILABLE_SLOT")

            if lang == "ta":
                slot_strs = [
                    f"{s.collection_date} {s.start_time}-{s.end_time} (காலியிடம்: {s.capacity - s.confirmed_bookings_count})"
                    for s in slots
                ]
                speech = f"கிடைக்கும் நேரங்கள்: {', '.join(slot_strs)}."
            else:
                slot_strs = [
                    f"{s.collection_date} {s.start_time}-{s.end_time} ({s.capacity - s.confirmed_bookings_count} open)"
                    for s in slots
                ]
                speech = f"Open collection slots: {', '.join(slot_strs)}."

            return VoiceService._respond(
                db,
                session,
                speech,
                "FIND_AVAILABLE_SLOT",
                data=[{"id": s.id, "date": s.collection_date, "time": f"{s.start_time}-{s.end_time}"} for s in slots],
            )

        # 5. Check personal booking status (STRICTLY requires verified session!)
        if any(w in text for w in ["status", "my booking", "நிலை", "முன்பதிவு நிலை", "எனது முன்பதிவு"]):
            if not session.is_verified or not session.beneficiary_id:
                speech = (
                    "உங்கள் தனிப்பட்ட முன்பதிவு விவரங்களை பார்க்க, முதலில் உங்கள் ரேஷன் அட்டை எண் மற்றும் தொலைபேசி எண்ணை சரிபார்க்கவும்."
                    if lang == "ta"
                    else "For your privacy, please verify your ration card number and phone number before checking booking status."
                )
                return VoiceService._respond(db, session, speech, "CHECK_BOOKING", state="AWAITING_VERIFICATION")

            booking = (
                db.query(Booking)
                .filter(Booking.beneficiary_id == session.beneficiary_id)
                .order_by(Booking.id.desc())
                .first()
            )
            if not booking:
                speech = (
                    "உங்களிடம் தற்போது முன்பதிவுகள் எதுவும் இல்லை."
                    if lang == "ta"
                    else "You do not have any bookings recorded yet."
                )
                return VoiceService._respond(db, session, speech, "CHECK_BOOKING")

            ref_masked = mask_identifier(booking.booking_reference)
            date_str = booking.slot.collection_date if booking.slot else "N/A"
            time_str = f"{booking.slot.start_time} - {booking.slot.end_time}" if booking.slot else "N/A"
            speech = (
                f"உங்கள் சமீபத்திய முன்பதிவு {ref_masked}. நிலை: {booking.status}. நாள்: {date_str} ({time_str})."
                if lang == "ta"
                else f"Your latest booking ending {ref_masked} is {booking.status} for {date_str} ({time_str})."
            )
            return VoiceService._respond(db, session, speech, "CHECK_BOOKING")

        # 6. Book ration (STRICTLY requires verified session + explicit confirmation!)
        if any(w in text for w in ["book", "reserve", "முன்பதிவு", "பதிவு செய்", "வாங்கு"]):
            if not session.is_verified or not session.beneficiary_id:
                speech = (
                    "முன்பதிவு செய்ய, முதலில் உங்கள் அடையாளத்தை (ரேஷன் அட்டை எண் + தொலைபேசி எண்) சரிபார்க்கவும்."
                    if lang == "ta"
                    else "To protect your account, please verify your ration card number and phone number before making a booking."
                )
                return VoiceService._respond(db, session, speech, "RATION_REQUEST", state="AWAITING_VERIFICATION")

            slot = (
                db.query(Slot)
                .filter(Slot.is_active == True, Slot.confirmed_bookings_count < Slot.capacity)
                .order_by(Slot.collection_date.asc(), Slot.start_time.asc())
                .first()
            )
            item = (
                db.query(RationItem)
                .filter(RationItem.is_active == True, RationItem.available_stock > 0)
                .order_by(RationItem.id.asc())
                .first()
            )
            if not slot or not item:
                speech = (
                    "மன்னிக்கவும், தற்போது பொருட்கள் அல்லது காலியிடங்கள் கிடைக்கவில்லை."
                    if lang == "ta"
                    else "Sorry, no open slots or available items were found."
                )
                return VoiceService._respond(db, session, speech, "RATION_REQUEST")

            qty = min(5.0, item.available_stock)
            if item.max_per_booking is not None:
                qty = min(qty, item.max_per_booking)

            pending = {
                "type": "CREATE_BOOKING",
                "slot_id": slot.id,
                "date": slot.collection_date,
                "time": f"{slot.start_time} - {slot.end_time}",
                "item_id": item.id,
                "item_name": item.name,
                "quantity": qty,
                "unit": item.unit,
            }
            session.pending_action_json = json.dumps(pending, ensure_ascii=False)
            speech = (
                f"{item.name} {qty} {item.unit}, நாள் {slot.collection_date}, நேரம் {slot.start_time}-{slot.end_time} "
                "என முன்பதிவு செய்யலாமா? உறுதி செய்ய 'ஆம்' எனவும், ரத்து செய்ய 'வேண்டாம்' எனவும் சொல்லவும்."
                if lang == "ta"
                else (
                    f"Ready to reserve {qty} {item.unit} of {item.name} for {slot.collection_date} "
                    f"({slot.start_time} - {slot.end_time}). Say 'yes' to confirm or 'no' to cancel."
                )
            )
            return VoiceService._respond(
                db, session, speech, "RATION_REQUEST", state="AWAITING_CONFIRMATION", data=pending
            )

        # 7. Default Fallback
        speech = (
            "மன்னிக்கவும், தங்களின் கோரிக்கை புரியவில்லை. 'பொருட்கள் இருப்பு', 'நேரம்', 'எனது முன்பதிவு', அல்லது 'முன்பதிவு செய்' என்று சொல்லலாம்."
            if lang == "ta"
            else "I did not understand that. You can ask for 'available stock', 'slots', 'my booking', 'book ration', or 'help'."
        )
        return VoiceService._respond(db, session, speech, "UNKNOWN_INTENT")
