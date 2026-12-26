from typing import Dict

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import verify_exotel_signature, verify_twilio_signature
from app.database import get_db
from app.models import VoiceSession
from app.schemas import (
    VoiceProcessRequest,
    VoiceProcessResponse,
    VoiceSessionInit,
    VoiceVerifyRequest,
)
from app.services.voice_service import VoiceService

router = APIRouter(prefix="/voice", tags=["AI Voice Assistant & Telephony"])


@router.get("/config")
def get_voice_config():
    """Honest telephony gateway status — never invents an unverified phone number."""
    return {
        "service_phone_number": settings.verified_service_phone,  # empty string unless configured + verified
        "telephony_provider": settings.TELEPHONY_PROVIDER,
        "telephony_number_verified": settings.TELEPHONY_NUMBER_VERIFIED,
        "is_live_configured": settings.is_live_telephony_configured,
        "sms_provider": settings.SMS_PROVIDER,
        "is_live_sms_configured": settings.is_live_sms_configured,
        "offline_demo_mode": settings.OFFLINE_DEMO_MODE,
        "voice_recording_enabled": settings.VOICE_RECORDING_ENABLED,
        "supported_languages": ["ta", "en"],
        "default_language": "ta",
        "description": (
            "Live telephony configured."
            if settings.is_live_telephony_configured
            else "Live phone-call provider is not configured. Using local offline voice simulator."
        ),
    }


@router.post("/session")
def create_voice_session(data: VoiceSessionInit, db: Session = Depends(get_db)):
    """Initialize a conversational voice simulator session (unverified by default)."""
    session = VoiceService.initialize_session(
        db=db,
        caller_phone=data.caller_phone,
        language=data.language,
    )
    return {
        "session_token": session.session_token,
        "language": session.language,
        "state": session.state,
        "is_verified": False,
        "is_simulator": not settings.is_live_telephony_configured,
        "welcome_message": session.last_prompt_text,
    }


@router.post("/verify")
def verify_voice_session(data: VoiceVerifyRequest, db: Session = Depends(get_db)):
    """Verify beneficiary identity inside a voice session before private lookups or bookings."""
    return VoiceService.verify_session_beneficiary(
        db=db,
        session_token=data.session_token,
        ration_card_number=data.ration_card_number,
        phone_number=data.phone_number,
    )


@router.post("/process", response_model=VoiceProcessResponse)
def process_voice_utterance(data: VoiceProcessRequest, db: Session = Depends(get_db)):
    """Process Tamil or English utterance via allowlisted backend tools."""
    return VoiceService.process_utterance(
        db=db,
        session_token=data.session_token,
        transcript=data.user_transcript,
        override_lang=data.language,
    )


async def _validate_provider_webhook(request: Request) -> Dict[str, str]:
    """Validate webhook signature when live telephony credentials are active."""
    form_data = await request.form()
    params = {k: str(v) for k, v in form_data.items()}

    if settings.TELEPHONY_PROVIDER == "twilio" and settings.TWILIO_AUTH_TOKEN:
        signature = request.headers.get("X-Twilio-Signature")
        target_url = (
            f"{settings.TELEPHONY_WEBHOOK_BASE_URL.rstrip('/')}{request.url.path}"
            if settings.TELEPHONY_WEBHOOK_BASE_URL
            else str(request.url)
        )
        if not verify_twilio_signature(target_url, params, signature, settings.TWILIO_AUTH_TOKEN):
            raise HTTPException(status_code=403, detail="Invalid Twilio webhook signature.")
    elif settings.TELEPHONY_PROVIDER == "exotel" and settings.EXOTEL_API_TOKEN:
        signature = request.headers.get("X-Exotel-Signature")
        body = await request.body()
        if not verify_exotel_signature(body, signature, settings.EXOTEL_API_TOKEN):
            raise HTTPException(status_code=403, detail="Invalid Exotel webhook signature.")
    return params


@router.post("/webhook/incoming")
async def telephony_incoming_webhook(request: Request, db: Session = Depends(get_db)):
    """Incoming telephony webhook (Twilio / Exotel compatible) with signature verification."""
    params = await _validate_provider_webhook(request)
    call_sid = params.get("CallSid")
    caller_phone = params.get("From")

    session = VoiceService.initialize_session(
        db,
        caller_phone=caller_phone,
        call_sid=call_sid,
        language="ta",
    )

    twiml_response = f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say language="ta-IN">வணக்கம்! ஸ்மார்ட் ரேஷன் உதவி மையத்திற்கு வரவேற்கிறோம்.</Say>
    <Gather numDigits="1" action="/api/voice/webhook/language?session={session.session_token}" method="POST" timeout="8">
        <Say language="ta-IN">தமிழுக்கு 1ஐ அழுத்தவும்.</Say>
        <Say language="en-IN">Press 2 for English.</Say>
    </Gather>
    <Say language="en-IN">No input received. Please call again later. Goodbye.</Say>
</Response>"""
    return Response(content=twiml_response, media_type="application/xml")


@router.post("/webhook/language")
async def telephony_language_webhook(
    session: str,
    request: Request,
    db: Session = Depends(get_db),
):
    """Handle DTMF language selection (1 = Tamil, 2 = English)."""
    params = await _validate_provider_webhook(request)
    digits = params.get("Digits", "1")
    lang = "ta" if digits == "1" else "en"

    vs = db.query(VoiceSession).filter(VoiceSession.session_token == session).first()
    if vs:
        vs.language = lang
        db.commit()

    prompt = (
        '<Say language="ta-IN">பொருட்கள் இருப்பு அறிய 1, நேர இடைவெளி அறிய 2, உதவிக்கு 0 அழுத்தவும்.</Say>'
        if lang == "ta"
        else '<Say language="en-IN">Press 1 for available ration stock, 2 for open collection slots, or 0 for help.</Say>'
    )
    twiml = f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Gather numDigits="1" input="dtmf speech" action="/api/voice/webhook/gather?session={session}" method="POST" timeout="10">
        {prompt}
    </Gather>
</Response>"""
    return Response(content=twiml, media_type="application/xml")


@router.post("/webhook/gather")
async def telephony_gather_webhook(
    session: str,
    request: Request,
    db: Session = Depends(get_db),
):
    """Route caller speech or DTMF digits to the exact same backend VoiceService."""
    params = await _validate_provider_webhook(request)
    digits = params.get("Digits", "")
    speech = params.get("SpeechResult", "")

    transcript_map = {"1": "stock", "2": "slot", "0": "help"}
    transcript = speech.strip() or transcript_map.get(digits, "")
    result = VoiceService.process_utterance(db, session_token=session, transcript=transcript)
    xml_lang = "ta-IN" if result["language"] == "ta" else "en-IN"
    safe_speech = (
        result["assistant_speech"]
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )
    twiml = f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say language="{xml_lang}">{safe_speech}</Say>
</Response>"""
    return Response(content=twiml, media_type="application/xml")
