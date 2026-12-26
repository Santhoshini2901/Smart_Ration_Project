import logging
from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import Base, engine, get_db
from app.db_migrations import ensure_additive_schema
from app.routers import (
    admins,
    beneficiaries,
    bookings,
    notifications,
    ration_items,
    reports,
    shops,
    slots,
    system,
    voice,
)

# Configure safe structured logging (never log passwords, OTPs, or full identifiers)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("smart_ration")

# Safe additive schema creation / migration (never drops or wipes existing tables/data)
Base.metadata.create_all(bind=engine)
ensure_additive_schema(engine)

app = FastAPI(
    title=settings.PROJECT_NAME,
    description=(
        "Centralized AI-Powered Smart Ration Management System for Beneficiaries, "
        "Fair Price Shop Staff, and Administrators."
    ),
    version="1.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# Narrowly configured CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


# Include Routers with /api prefix
app.include_router(system.router, prefix=settings.API_PREFIX)
app.include_router(shops.router, prefix=settings.API_PREFIX)
app.include_router(beneficiaries.router, prefix=settings.API_PREFIX)
app.include_router(ration_items.router, prefix=settings.API_PREFIX)
app.include_router(slots.router, prefix=settings.API_PREFIX)
app.include_router(bookings.router, prefix=settings.API_PREFIX)
app.include_router(admins.router, prefix=settings.API_PREFIX)
app.include_router(notifications.router, prefix=settings.API_PREFIX)
app.include_router(reports.router, prefix=settings.API_PREFIX)
app.include_router(voice.router, prefix=settings.API_PREFIX)


@app.get("/")
def root():
    return {
        "project": settings.PROJECT_NAME,
        "status": "online",
        "mode": "offline_local_demo" if settings.OFFLINE_DEMO_MODE else "production",
        "docs": "/docs",
        "api_prefix": settings.API_PREFIX,
        "live_telephony_configured": settings.is_live_telephony_configured,
        "helpline": settings.verified_service_phone or None,
    }


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    """Health check endpoint verifying database connectivity."""
    try:
        db.execute(text("SELECT 1"))
        return {
            "status": "healthy",
            "database": "connected",
            "offline_demo_mode": settings.OFFLINE_DEMO_MODE,
        }
    except Exception as exc:
        logger.error("Health check failed: %s", type(exc).__name__)
        return {
            "status": "unhealthy",
            "database": "error",
        }
