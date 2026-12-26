from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field


# --- SHOP SCHEMAS ---
class ShopCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    code: str = Field(..., min_length=2, max_length=50)
    address: str = Field(..., min_length=5, max_length=255)
    phone: Optional[str] = None
    opening_hours: str = "09:00 AM - 05:00 PM (Mon-Sat)"


class ShopResponse(BaseModel):
    id: int
    name: str
    code: str
    address: str
    phone: Optional[str] = None
    opening_hours: Optional[str] = None
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


# --- BENEFICIARY SCHEMAS ---
class BeneficiaryBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    ration_card_number: str = Field(..., min_length=5, max_length=50)
    phone_number: str = Field(..., min_length=8, max_length=20)
    address: Optional[str] = None
    language_preference: str = Field("ta", pattern="^(ta|en)$")
    home_shop_id: Optional[int] = None


class BeneficiaryCreate(BeneficiaryBase):
    pass


class BeneficiaryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone_number: Optional[str] = Field(None, min_length=8, max_length=20)
    address: Optional[str] = None
    language_preference: Optional[str] = Field(None, pattern="^(ta|en)$")
    home_shop_id: Optional[int] = None
    is_active: Optional[bool] = None


class BeneficiaryResponse(BaseModel):
    """Masked least-privilege view returned in lists and to non-owning roles."""
    id: int
    name: str
    ration_card_number: str  # masked in router for list/non-owner
    phone_number: str        # masked in router for list/non-owner
    address: Optional[str] = None  # masked/redacted in router for lists
    language_preference: str
    home_shop_id: Optional[int] = None
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BeneficiaryLoginRequest(BaseModel):
    ration_card_number: str
    phone_number: str


# --- RATION ITEM SCHEMAS ---
class RationItemBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    unit: str = "kg"
    low_stock_threshold: float = Field(20.0, ge=0.0)
    max_per_booking: Optional[float] = Field(None, gt=0.0)
    description: Optional[str] = None


class RationItemCreate(RationItemBase):
    total_stock: float = Field(0.0, ge=0.0)


class RationItemUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    unit: Optional[str] = None
    low_stock_threshold: Optional[float] = Field(None, ge=0.0)
    max_per_booking: Optional[float] = Field(None, gt=0.0)
    description: Optional[str] = None
    is_active: Optional[bool] = None


class RationItemStockAdjustment(BaseModel):
    quantity_delta: float
    reason: str = Field(..., min_length=3, max_length=255)
    change_type: str = Field("ADJUSTMENT", pattern="^(RESTOCK|ADJUSTMENT)$")


class RationItemResponse(BaseModel):
    id: int
    name: str
    unit: str
    total_stock: float
    reserved_stock: float
    available_stock: float
    low_stock_threshold: float
    max_per_booking: Optional[float] = None
    is_active: bool
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- SLOT SCHEMAS ---
class SlotCreate(BaseModel):
    collection_date: str  # YYYY-MM-DD
    start_time: str       # e.g. "10:00 AM"
    end_time: str         # e.g. "11:00 AM"
    capacity: int = Field(15, ge=1, le=500)
    shop_id: Optional[int] = None


class SlotUpdate(BaseModel):
    capacity: Optional[int] = Field(None, ge=1, le=500)
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    is_active: Optional[bool] = None


class SlotResponse(BaseModel):
    id: int
    collection_date: str
    start_time: str
    end_time: str
    capacity: int
    confirmed_bookings_count: int
    remaining_capacity: int
    is_active: bool
    shop_id: Optional[int] = None
    shop_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# --- BOOKING SCHEMAS ---
class BookingItemRequest(BaseModel):
    ration_item_id: int
    requested_quantity: float = Field(..., gt=0.0)


class BookingItemResponse(BaseModel):
    id: int
    ration_item_id: int
    ration_item_name: str
    requested_quantity: float
    delivered_quantity: Optional[float] = None
    unit: str

    model_config = ConfigDict(from_attributes=True)


class BookingCreate(BaseModel):
    beneficiary_id: Optional[int] = None  # Defaults to authenticated beneficiary
    slot_id: int
    items: List[BookingItemRequest]
    idempotency_key: Optional[str] = Field(None, max_length=100)


class BookingRescheduleRequest(BaseModel):
    new_slot_id: int


class BookingResponse(BaseModel):
    id: int
    booking_reference: str
    beneficiary_id: int
    beneficiary_name: Optional[str] = None
    beneficiary_ration_card: Optional[str] = None
    slot_id: int
    shop_id: Optional[int] = None
    shop_name: Optional[str] = None
    collection_date: Optional[str] = None
    slot_time: Optional[str] = None
    status: str
    verification_status: str
    preparation_status: str
    items: List[BookingItemResponse]
    pickup_otp: Optional[str] = None  # Returned ONLY to owner at creation/regeneration
    pickup_otp_expires_at: Optional[datetime] = None
    pickup_completed_at: Optional[datetime] = None
    pickup_notes: Optional[str] = None
    cancellation_reason: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BookingVerifyRequest(BaseModel):
    collection_otp: str = Field(..., min_length=4, max_length=12)


class HandoverItemQuantity(BaseModel):
    ration_item_id: int
    delivered_quantity: float = Field(..., gt=0.0)


class BookingPickupRequest(BaseModel):
    staff_id: Optional[int] = None
    notes: Optional[str] = None
    handed_items: Optional[List[HandoverItemQuantity]] = None


class BookingCancelRequest(BaseModel):
    cancellation_reason: str = Field("Requested by beneficiary", max_length=255)


class PreparationStatusUpdate(BaseModel):
    preparation_status: str = Field(..., pattern="^(PENDING|IN_PROGRESS|READY)$")


# --- ADMIN / STAFF SCHEMAS ---
ALLOWED_STAFF_ROLES = "^(admin|staff|manager|district_officer|auditor|developer)$"


class AdminCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: str
    full_name: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=8)
    role: str = Field("staff", pattern=ALLOWED_STAFF_ROLES)
    shop_id: Optional[int] = None


class AdminLogin(BaseModel):
    username: str
    password: str


class AdminResponse(BaseModel):
    id: int
    username: str
    email: str
    full_name: str
    role: str
    shop_id: Optional[int] = None
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime
    user: AdminResponse


# --- NOTIFICATION SCHEMAS ---
class NotificationResponse(BaseModel):
    id: int
    beneficiary_id: int
    title_en: str
    title_ta: str
    message_en: str
    message_ta: str
    notification_type: str
    channel: str
    status: str
    error_message: Optional[str] = None
    retry_count: int = 0
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- AUDIT AND REPORTS ---
class AuditLogResponse(BaseModel):
    id: int
    actor_type: str
    actor_id: Optional[str] = None
    action: str
    target_type: Optional[str] = None
    target_id: Optional[str] = None
    details: Optional[str] = None
    ip_address: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class StockMovementResponse(BaseModel):
    id: int
    ration_item_id: int
    ration_item_name: Optional[str] = None
    change_type: str
    quantity: float
    unit: str
    previous_stock: float
    new_stock: float
    reason: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DashboardSummaryResponse(BaseModel):
    total_beneficiaries: int
    today_bookings: int
    pending_pickups: int
    completed_collections: int
    cancelled_bookings: int
    low_stock_items_count: int
    total_physical_stock: float
    total_reserved_stock: float
    total_available_stock: float


# --- VOICE ASSISTANT SCHEMAS ---
class VoiceSessionInit(BaseModel):
    caller_phone: Optional[str] = None
    language: str = Field("ta", pattern="^(ta|en)$")


class VoiceProcessRequest(BaseModel):
    session_token: str
    user_transcript: str
    language: Optional[str] = Field(None, pattern="^(ta|en)$")


class VoiceVerifyRequest(BaseModel):
    session_token: str
    ration_card_number: str
    phone_number: str


class VoiceProcessResponse(BaseModel):
    session_token: str
    language: str
    assistant_speech: str
    detected_intent: str
    state: str
    is_verified: bool = False
    action_taken: Optional[str] = None
    booking_reference: Optional[str] = None
    data: Optional[Any] = None
