import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timezone
from typing import Dict, Optional


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Normalize naive SQLite datetimes to timezone-aware UTC for safe comparison."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def hash_password(password: str) -> str:
    """Hash password using PBKDF2-HMAC-SHA256 with 120,000 iterations and random salt."""
    salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        120000,
    ).hex()
    return f"pbkdf2_sha256${salt}${key}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against stored hash using constant-time comparison."""
    try:
        parts = hashed_password.split("$")
        if len(parts) == 3 and parts[0] == "pbkdf2_sha256":
            _, salt, expected_key = parts
            iterations = 120000
        elif len(parts) == 2:
            # Backward compatibility with initial demo format
            salt, expected_key = parts
            iterations = 100000
        else:
            return False

        computed_key = hashlib.pbkdf2_hmac(
            "sha256",
            plain_password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations,
        ).hex()
        return hmac.compare_digest(computed_key, expected_key)
    except Exception:
        return False


def generate_collection_otp() -> str:
    """Generate unpredictable 6-digit cryptographic pickup OTP."""
    return str(secrets.randbelow(900000) + 100000)


def hash_secret_token(token: str) -> str:
    """Hash opaque session token or OTP using SHA-256 (never store plain secrets)."""
    return hashlib.sha256(token.strip().encode("utf-8")).hexdigest()


def hash_collection_otp(otp: str) -> str:
    """Hash collection OTP for secure backend-only storage."""
    return hash_secret_token(otp)


def verify_collection_otp(plain_otp: str, hashed_otp: str) -> bool:
    """Verify pickup OTP using constant-time comparison."""
    if not plain_otp or not hashed_otp:
        return False
    computed = hash_collection_otp(plain_otp)
    return hmac.compare_digest(computed, hashed_otp)


def mask_identifier(val: Optional[str], keep_last: int = 4) -> str:
    """Mask sensitive ration card number, e.g. TN04-2024-8931 -> ****8931."""
    if not val:
        return ""
    clean = val.strip()
    if len(clean) <= keep_last:
        return "*" * len(clean)
    return f"****{clean[-keep_last:]}"


def mask_phone(phone: Optional[str], keep_last: int = 4) -> str:
    """Mask phone number, e.g. 9876543210 -> ******3210."""
    if not phone:
        return ""
    clean = phone.strip()
    if len(clean) <= keep_last:
        return "*" * len(clean)
    return f"******{clean[-keep_last:]}"


def mask_address(address: Optional[str]) -> str:
    """Redact street-level address details for least-privilege list views."""
    if not address:
        return ""
    parts = [p.strip() for p in address.split(",") if p.strip()]
    if len(parts) <= 1:
        return "Restricted"
    return f"***, {', '.join(parts[-2:])}"


def generate_session_token() -> str:
    """Generate cryptographically secure session token."""
    return secrets.token_urlsafe(32)


def compute_twilio_signature(url: str, params: Dict[str, str], auth_token: str) -> str:
    """Compute Twilio X-Twilio-Signature (HMAC-SHA1 base64)."""
    data = url
    for key in sorted(params.keys()):
        data += f"{key}{params[key]}"
    digest = hmac.new(auth_token.encode("utf-8"), data.encode("utf-8"), hashlib.sha1).digest()
    return base64.b64encode(digest).decode("utf-8")


def verify_twilio_signature(url: str, params: Dict[str, str], signature: Optional[str], auth_token: str) -> bool:
    """Validate Twilio webhook signature using constant-time comparison."""
    if not signature or not auth_token:
        return False
    expected = compute_twilio_signature(url, params, auth_token)
    return hmac.compare_digest(expected, signature.strip())


def verify_exotel_signature(payload: bytes, signature: Optional[str], api_token: str) -> bool:
    """Validate Exotel webhook HMAC-SHA256 signature."""
    if not signature or not api_token:
        return False
    expected = hmac.new(api_token.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip())
