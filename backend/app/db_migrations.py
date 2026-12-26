"""Safe additive database migrations so existing SQLite/PostgreSQL data is never wiped."""
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


ADDITIVE_COLUMNS = [
    ("shops", "opening_hours", "VARCHAR(100) DEFAULT '09:00 AM - 05:00 PM (Mon-Sat)'"),
    ("beneficiaries", "home_shop_id", "INTEGER"),
    ("ration_items", "max_per_booking", "FLOAT"),
    ("bookings", "idempotency_key", "VARCHAR(100)"),
    ("bookings", "pickup_otp_used", "BOOLEAN DEFAULT 0"),
    ("bookings", "pickup_notes", "VARCHAR(255)"),
    ("booking_items", "delivered_quantity", "FLOAT"),
    ("admin_users", "failed_login_attempts", "INTEGER DEFAULT 0"),
    ("admin_users", "locked_until", "DATETIME"),
    ("notifications", "event_key", "VARCHAR(120)"),
    ("notifications", "error_message", "VARCHAR(255)"),
    ("notifications", "retry_count", "INTEGER DEFAULT 0"),
    ("voice_sessions", "is_verified", "BOOLEAN DEFAULT 0"),
    ("voice_sessions", "pending_action_json", "TEXT"),
    ("voice_sessions", "last_prompt_text", "TEXT"),
    ("voice_sessions", "expires_at", "DATETIME"),
]


def ensure_additive_schema(engine: Engine) -> None:
    """Add any missing columns without dropping tables or destroying existing data."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())

    with engine.begin() as conn:
        for table_name, col_name, col_def in ADDITIVE_COLUMNS:
            if table_name not in existing_tables:
                continue
            existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
            if col_name not in existing_cols:
                conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}"))
