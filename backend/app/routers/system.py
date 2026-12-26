from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import get_db

router = APIRouter(prefix="/system", tags=["System Status"])


@router.get("/status")
def get_system_status(db: Session = Depends(get_db)):
    """Honest integration & offline-mode status endpoint."""
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    db_engine = "sqlite" if settings.DATABASE_URL.startswith("sqlite") else "postgresql"

    return {
        "project": settings.PROJECT_NAME,
        "offline_demo_mode": settings.OFFLINE_DEMO_MODE,
        "timezone": settings.TIMEZONE,
        "opening_hours": settings.SHOP_OPENING_HOURS,
        "database": {
            "status": "connected" if db_ok else "error",
            "engine": db_engine,
            "production_recommended": "postgresql",
        },
        "integrations": {
            "telephony": {
                "provider": settings.TELEPHONY_PROVIDER,
                "status": "configured" if settings.is_live_telephony_configured else "not_configured",
                "verified_phone_number": settings.verified_service_phone,
                "local_simulator_available": True,
            },
            "sms": {
                "provider": settings.SMS_PROVIDER,
                "status": "configured" if settings.is_live_sms_configured else "in_app_only",
            },
            "ai_nlp": {
                "status": "local_deterministic_simulator",
                "cloud_provider_configured": False,
            },
            "government_api": {
                "status": "connected" if settings.GOV_API_ENABLED else "not_configured",
                "note": "Official government ration databases are NOT connected automatically.",
            },
        },
    }
