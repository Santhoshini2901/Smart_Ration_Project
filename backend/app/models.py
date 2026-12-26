from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.core.security import utc_now
from app.database import Base


class Shop(Base):
    __tablename__ = "shops"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    code = Column(String(50), unique=True, index=True, nullable=False)
    address = Column(String(255), nullable=False)
    phone = Column(String(20), nullable=True)
    opening_hours = Column(String(100), default="09:00 AM - 05:00 PM (Mon-Sat)")
    is_active = Column(Boolean, default=True)

    slots = relationship("Slot", back_populates="shop")
    staff_users = relationship("AdminUser", back_populates="shop")


class Beneficiary(Base):
    __tablename__ = "beneficiaries"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    ration_card_number = Column(String(50), unique=True, index=True, nullable=False)
    phone_number = Column(String(20), index=True, nullable=False)
    address = Column(String(255), nullable=True)
    language_preference = Column(String(10), default="ta")  # "ta" or "en"
    home_shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    bookings = relationship("Booking", back_populates="beneficiary")
    notifications = relationship("Notification", back_populates="beneficiary")


class RationItem(Base):
    __tablename__ = "ration_items"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True, nullable=False)
    unit = Column(String(20), nullable=False, default="kg")
    total_stock = Column(Float, nullable=False, default=0.0)
    reserved_stock = Column(Float, nullable=False, default=0.0)
    available_stock = Column(Float, nullable=False, default=0.0)
    low_stock_threshold = Column(Float, default=20.0)
    max_per_booking = Column(Float, nullable=True)
    description = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    booking_items = relationship("BookingItem", back_populates="ration_item")
    stock_movements = relationship("StockMovement", back_populates="ration_item")


class Slot(Base):
    __tablename__ = "slots"

    id = Column(Integer, primary_key=True, index=True)
    collection_date = Column(String(20), index=True, nullable=False)  # YYYY-MM-DD
    start_time = Column(String(20), nullable=False)  # e.g. "10:00 AM"
    end_time = Column(String(20), nullable=False)    # e.g. "11:00 AM"
    capacity = Column(Integer, nullable=False, default=15)
    confirmed_bookings_count = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True)
    created_at = Column(DateTime, default=utc_now)

    shop = relationship("Shop", back_populates="slots")
    bookings = relationship("Booking", back_populates="slot")


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    booking_reference = Column(String(50), unique=True, index=True, nullable=False)
    idempotency_key = Column(String(100), unique=True, index=True, nullable=True)
    beneficiary_id = Column(Integer, ForeignKey("beneficiaries.id"), nullable=False)
    slot_id = Column(Integer, ForeignKey("slots.id"), nullable=False)

    # State Machine: CONFIRMED -> PREPARED -> VERIFIED -> COMPLETED (or CANCELLED)
    status = Column(String(30), default="CONFIRMED", index=True)
    verification_status = Column(String(30), default="UNVERIFIED", index=True)  # UNVERIFIED, VERIFIED, FAILED
    preparation_status = Column(String(30), default="PENDING")  # PENDING, IN_PROGRESS, READY

    # Secure Pickup Authorization (hashed single-use secret only)
    pickup_otp_hash = Column(String(128), nullable=True)
    pickup_otp_expires_at = Column(DateTime, nullable=True)
    pickup_otp_attempts = Column(Integer, default=0)
    pickup_otp_used = Column(Boolean, default=False)

    pickup_completed_at = Column(DateTime, nullable=True)
    pickup_staff_id = Column(Integer, nullable=True)
    pickup_notes = Column(String(255), nullable=True)
    cancellation_reason = Column(String(255), nullable=True)

    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    beneficiary = relationship("Beneficiary", back_populates="bookings")
    slot = relationship("Slot", back_populates="bookings")
    items = relationship("BookingItem", back_populates="booking", cascade="all, delete-orphan")


class BookingItem(Base):
    __tablename__ = "booking_items"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False)
    ration_item_id = Column(Integer, ForeignKey("ration_items.id"), nullable=False)
    requested_quantity = Column(Float, nullable=False)
    delivered_quantity = Column(Float, nullable=True)
    unit = Column(String(20), nullable=False, default="kg")

    booking = relationship("Booking", back_populates="items")
    ration_item = relationship("RationItem", back_populates="booking_items")


class AdminUser(Base):
    __tablename__ = "admin_users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(String(30), default="staff")  # admin, staff, manager, district_officer, auditor, developer
    shop_id = Column(Integer, ForeignKey("shops.id"), nullable=True)
    password_hash = Column(String(255), nullable=False)
    failed_login_attempts = Column(Integer, default=0)
    locked_until = Column(DateTime, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utc_now)

    shop = relationship("Shop", back_populates="staff_users")


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id = Column(Integer, primary_key=True, index=True)
    token_hash = Column(String(128), unique=True, index=True, nullable=False)
    actor_type = Column(String(20), nullable=False)  # beneficiary | staff
    actor_id = Column(Integer, nullable=False, index=True)
    role = Column(String(30), nullable=False)
    shop_id = Column(Integer, nullable=True)
    expires_at = Column(DateTime, nullable=False)
    is_revoked = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utc_now)


class StockMovement(Base):
    __tablename__ = "stock_movements"

    id = Column(Integer, primary_key=True, index=True)
    ration_item_id = Column(Integer, ForeignKey("ration_items.id"), nullable=False)
    change_type = Column(String(50), nullable=False)  # RESTOCK, RESERVATION, RELEASE, PICKUP_DELIVERY, ADJUSTMENT
    quantity = Column(Float, nullable=False)
    unit = Column(String(20), nullable=False)
    previous_stock = Column(Float, nullable=False)
    new_stock = Column(Float, nullable=False)
    reason = Column(String(255), nullable=True)
    performed_by_user_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=utc_now)

    ration_item = relationship("RationItem", back_populates="stock_movements")


class DistributionTransaction(Base):
    __tablename__ = "distribution_transactions"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), unique=True, nullable=False)
    beneficiary_id = Column(Integer, ForeignKey("beneficiaries.id"), nullable=False)
    shop_id = Column(Integer, nullable=True)
    staff_id = Column(Integer, nullable=True)
    items_summary = Column(Text, nullable=False)  # JSON-formatted summary of items handed over
    created_at = Column(DateTime, default=utc_now)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    beneficiary_id = Column(Integer, ForeignKey("beneficiaries.id"), nullable=False)
    event_key = Column(String(120), unique=True, index=True, nullable=True)
    title_en = Column(String(150), nullable=False)
    title_ta = Column(String(150), nullable=False)
    message_en = Column(Text, nullable=False)
    message_ta = Column(Text, nullable=False)
    notification_type = Column(String(50), default="BOOKING_CONFIRMED")
    channel = Column(String(20), default="in_app")  # in_app, sms
    status = Column(String(30), default="DELIVERED")  # DELIVERED, QUEUED, SENT, FAILED, NOT_CONFIGURED
    error_message = Column(String(255), nullable=True)
    retry_count = Column(Integer, default=0)
    is_read = Column(Boolean, default=False)
    external_id = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=utc_now)
    sent_at = Column(DateTime, nullable=True)

    beneficiary = relationship("Beneficiary", back_populates="notifications")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_type = Column(String(30), nullable=False)  # admin, staff, beneficiary, system, voice, anonymous
    actor_id = Column(String(50), nullable=True)
    action = Column(String(100), nullable=False)
    target_type = Column(String(50), nullable=True)
    target_id = Column(String(50), nullable=True)
    details = Column(Text, nullable=True)
    ip_address = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=utc_now)


class VoiceSession(Base):
    __tablename__ = "voice_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_token = Column(String(100), unique=True, index=True, nullable=False)
    call_sid = Column(String(100), unique=True, index=True, nullable=True)
    beneficiary_id = Column(Integer, ForeignKey("beneficiaries.id"), nullable=True)
    is_verified = Column(Boolean, default=False)
    language = Column(String(10), default="ta")
    current_intent = Column(String(50), default="GREETING")
    state = Column(String(50), default="AWAITING_INPUT")
    pending_action_json = Column(Text, nullable=True)
    last_prompt_text = Column(Text, nullable=True)
    caller_phone = Column(String(20), nullable=True)
    is_active = Column(Boolean, default=True)
    expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)
