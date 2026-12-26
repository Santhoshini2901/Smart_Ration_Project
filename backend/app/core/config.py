from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "AI-Powered Smart Ration Management System"
    API_PREFIX: str = "/api"
    SECRET_KEY: str = "CHANGE_ME_LOCAL_DEV_ONLY_REPLACE_IN_PRODUCTION"

    # Database: SQLite for zero-setup offline local demo; PostgreSQL for production
    DATABASE_URL: str = "sqlite:///./smart_ration.db"

    # Telephony & Voice Configuration (HONEST DEFAULTS: not configured until real provider is set)
    TELEPHONY_PROVIDER: str = "mock"  # mock | twilio | exotel
    TELEPHONY_NUMBER_VERIFIED: bool = False
    SERVICE_PHONE_NUMBER: str = ""  # Set ONLY when a real verified provider number exists
    TELEPHONY_WEBHOOK_BASE_URL: str = ""
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_PHONE_NUMBER: str = ""
    EXOTEL_ACCOUNT_SID: str = ""
    EXOTEL_API_KEY: str = ""
    EXOTEL_API_TOKEN: str = ""
    EXOTEL_PHONE_NUMBER: str = ""
    VOICE_RECORDING_ENABLED: bool = False

    # SMS / Notification Configuration
    SMS_PROVIDER: str = "in_app"  # in_app | mock | twilio
    SMS_SENDER_ID: str = ""

    # Official Government API (NOT CONNECTED by default)
    GOV_API_ENABLED: bool = False
    GOV_API_BASE_URL: str = ""

    # Operational Flags
    OFFLINE_DEMO_MODE: bool = True
    ALLOW_SELF_REGISTRATION: bool = True
    TIMEZONE: str = "Asia/Kolkata"
    SHOP_OPENING_HOURS: str = "09:00 AM - 05:00 PM (Mon-Sat)"

    # Security & Auth
    SESSION_EXPIRY_HOURS: int = 12
    VOICE_SESSION_EXPIRY_MINUTES: int = 15
    OTP_EXPIRY_MINUTES: int = 15
    MAX_OTP_ATTEMPTS: int = 3
    MAX_LOGIN_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 10

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def is_live_telephony_configured(self) -> bool:
        if self.TELEPHONY_PROVIDER == "twilio":
            return bool(
                self.TELEPHONY_NUMBER_VERIFIED
                and self.SERVICE_PHONE_NUMBER.strip()
                and self.TWILIO_ACCOUNT_SID.strip()
                and self.TWILIO_AUTH_TOKEN.strip()
            )
        if self.TELEPHONY_PROVIDER == "exotel":
            return bool(
                self.TELEPHONY_NUMBER_VERIFIED
                and self.SERVICE_PHONE_NUMBER.strip()
                and self.EXOTEL_ACCOUNT_SID.strip()
                and self.EXOTEL_API_KEY.strip()
                and self.EXOTEL_API_TOKEN.strip()
            )
        return False

    @property
    def is_live_sms_configured(self) -> bool:
        if self.SMS_PROVIDER == "twilio":
            return bool(
                self.TWILIO_ACCOUNT_SID.strip()
                and self.TWILIO_AUTH_TOKEN.strip()
                and (self.TWILIO_PHONE_NUMBER.strip() or self.SMS_SENDER_ID.strip())
            )
        return False

    @property
    def verified_service_phone(self) -> str:
        """Return phone number ONLY when genuinely configured and marked verified."""
        if self.TELEPHONY_NUMBER_VERIFIED and self.SERVICE_PHONE_NUMBER.strip():
            return self.SERVICE_PHONE_NUMBER.strip()
        return ""


settings = Settings()
