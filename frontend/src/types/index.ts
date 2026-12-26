export type Language = 'ta' | 'en';

export type UserRole =
  | 'beneficiary'
  | 'staff'
  | 'manager'
  | 'district_officer'
  | 'admin'
  | 'auditor'
  | 'developer';

export interface Shop {
  id: number;
  name: string;
  code: string;
  address: string;
  phone?: string;
  opening_hours?: string;
  is_active: boolean;
}

export interface Beneficiary {
  id: number;
  name: string;
  ration_card_number: string;
  phone_number: string;
  address?: string;
  language_preference: Language;
  home_shop_id?: number;
  is_active?: boolean;
  created_at?: string;
  masked_card?: string;
  masked_phone?: string;
}

export interface RationItem {
  id: number;
  name: string;
  unit: string;
  total_stock: number;
  reserved_stock: number;
  available_stock: number;
  low_stock_threshold: number;
  max_per_booking?: number | null;
  is_active: boolean;
  description?: string;
  updated_at?: string;
}

export interface StockMovement {
  id: number;
  ration_item_id: number;
  ration_item_name?: string;
  change_type: string;
  quantity: number;
  unit: string;
  previous_stock: number;
  new_stock: number;
  reason?: string;
  created_at: string;
}

export interface Slot {
  id: number;
  collection_date: string;
  start_time: string;
  end_time: string;
  capacity: number;
  confirmed_bookings_count: number;
  remaining_capacity: number;
  is_active: boolean;
  shop_id?: number;
  shop_name?: string;
}

export interface BookingItem {
  id: number;
  ration_item_id: number;
  ration_item_name: string;
  requested_quantity: number;
  delivered_quantity?: number | null;
  unit: string;
}

export interface Booking {
  id: number;
  booking_reference: string;
  beneficiary_id: number;
  beneficiary_name?: string;
  beneficiary_ration_card?: string;
  slot_id: number;
  shop_id?: number;
  shop_name?: string;
  collection_date?: string;
  slot_time?: string;
  status: 'PENDING' | 'CONFIRMED' | 'PREPARED' | 'VERIFIED' | 'COMPLETED' | 'CANCELLED';
  verification_status: 'UNVERIFIED' | 'VERIFIED' | 'FAILED';
  preparation_status: 'PENDING' | 'IN_PROGRESS' | 'READY';
  items: BookingItem[];
  pickup_otp?: string;
  pickup_otp_expires_at?: string;
  pickup_completed_at?: string;
  pickup_notes?: string;
  cancellation_reason?: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  beneficiary_id: number;
  title_en: string;
  title_ta: string;
  message_en: string;
  message_ta: string;
  notification_type: string;
  channel: string;
  status: string;
  error_message?: string;
  retry_count?: number;
  is_read: boolean;
  created_at: string;
}

export interface DashboardSummary {
  total_beneficiaries: number;
  today_bookings: number;
  pending_pickups: number;
  completed_collections: number;
  cancelled_bookings: number;
  low_stock_items_count: number;
  total_physical_stock: number;
  total_reserved_stock: number;
  total_available_stock: number;
}

export interface ReconciliationItem {
  item_id: number;
  name: string;
  unit: string;
  total_stock: number;
  stored_reserved: number;
  calculated_reserved: number;
  stored_available: number;
  calculated_available: number;
  has_discrepancy: boolean;
}

export interface SlotOccupancyItem {
  slot_id: number;
  collection_date: string;
  time_window: string;
  capacity: number;
  booked: number;
  remaining: number;
  occupancy_percent: number;
  shop_id?: number;
}

export interface ItemDistributionItem {
  item_id: number;
  name: string;
  unit: string;
  total_delivered: number;
  completed_bookings: number;
  current_available: number;
}

export interface AuditLog {
  id: number;
  actor_type: string;
  actor_id?: string;
  action: string;
  target_type?: string;
  target_id?: string;
  details?: string;
  ip_address?: string;
  created_at: string;
}

export interface VoiceConfig {
  service_phone_number: string;
  telephony_provider: string;
  telephony_number_verified: boolean;
  is_live_configured: boolean;
  sms_provider: string;
  is_live_sms_configured: boolean;
  offline_demo_mode: boolean;
  voice_recording_enabled: boolean;
  supported_languages: string[];
  default_language: string;
  description: string;
}

export interface SystemStatus {
  project: string;
  offline_demo_mode: boolean;
  timezone: string;
  opening_hours: string;
  database: {
    status: string;
    engine: string;
    production_recommended: string;
  };
  integrations: {
    telephony: {
      provider: string;
      status: string;
      verified_phone_number: string;
      local_simulator_available: boolean;
    };
    sms: {
      provider: string;
      status: string;
    };
    ai_nlp: {
      status: string;
      cloud_provider_configured: boolean;
    };
    government_api: {
      status: string;
      note: string;
    };
  };
}

export interface VoiceMessage {
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  intent?: string;
}
