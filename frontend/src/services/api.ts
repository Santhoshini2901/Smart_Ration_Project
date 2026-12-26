import {
  AuditLog,
  Beneficiary,
  Booking,
  DashboardSummary,
  ItemDistributionItem,
  NotificationItem,
  RationItem,
  ReconciliationItem,
  Shop,
  Slot,
  SlotOccupancyItem,
  StockMovement,
  SystemStatus,
  VoiceConfig,
} from '../types';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

function getAuthHeader(): Record<string, string> {
  const token = localStorage.getItem('smart_ration_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...getAuthHeader(),
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let errDetail = 'Request failed';
    try {
      const errJson = await res.json();
      errDetail =
        typeof errJson.detail === 'object'
          ? JSON.stringify(errJson.detail)
          : errJson.detail || JSON.stringify(errJson);
    } catch {
      errDetail = (await res.text()) || `HTTP ${res.status}`;
    }
    if (res.status === 401 && !endpoint.includes('/login')) {
      window.dispatchEvent(new CustomEvent('smart-ration:unauthorized'));
    }
    throw new Error(errDetail);
  }
  return (await res.json()) as T;
}

export const api = {
  // System & Shops
  getSystemStatus(): Promise<SystemStatus> {
    return request<SystemStatus>('/api/system/status');
  },
  getShops(): Promise<Shop[]> {
    return request<Shop[]>('/api/shops/');
  },

  // Ration Items
  getRationItems(): Promise<RationItem[]> {
    return request<RationItem[]>('/api/ration-items/');
  },
  createRationItem(data: {
    name: string;
    unit: string;
    total_stock: number;
    low_stock_threshold: number;
    max_per_booking?: number | null;
    description?: string;
  }): Promise<RationItem> {
    return request<RationItem>('/api/ration-items/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  adjustStock(itemId: number, delta: number, reason: string): Promise<RationItem> {
    return request<RationItem>(`/api/ration-items/${itemId}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({
        quantity_delta: delta,
        reason,
        change_type: delta >= 0 ? 'RESTOCK' : 'ADJUSTMENT',
      }),
    });
  },
  getAllStockMovements(limit = 100): Promise<StockMovement[]> {
    return request<StockMovement[]>(`/api/ration-items/movements/all?limit=${limit}`);
  },

  // Slots
  getSlots(dateStr?: string, shopId?: number): Promise<Slot[]> {
    const params = new URLSearchParams();
    if (dateStr) params.append('date', dateStr);
    if (shopId !== undefined) params.append('shop_id', String(shopId));
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<Slot[]>(`/api/slots/${query}`);
  },
  createSlot(data: {
    collection_date: string;
    start_time: string;
    end_time: string;
    capacity: number;
    shop_id?: number;
  }): Promise<Slot> {
    return request<Slot>('/api/slots/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  updateSlot(slotId: number, data: { capacity?: number; is_active?: boolean }): Promise<Slot> {
    return request<Slot>(`/api/slots/${slotId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  // Beneficiary
  registerBeneficiary(data: {
    name: string;
    ration_card_number: string;
    phone_number: string;
    address?: string;
    language_preference: 'ta' | 'en';
  }): Promise<Beneficiary> {
    return request<Beneficiary>('/api/beneficiaries/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  listBeneficiaries(search?: string): Promise<Beneficiary[]> {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<Beneficiary[]>(`/api/beneficiaries/${q}`);
  },
  loginBeneficiary(rationCard: string, phone: string) {
    return request<{ token: string; expires_at: string; beneficiary: Beneficiary }>(
      '/api/beneficiaries/login',
      {
        method: 'POST',
        body: JSON.stringify({ ration_card_number: rationCard, phone_number: phone }),
      }
    );
  },
  getBeneficiaryBookings(beneficiaryId: number): Promise<Booking[]> {
    return request<Booking[]>(`/api/beneficiaries/${beneficiaryId}/bookings`);
  },
  getBeneficiaryNotifications(beneficiaryId: number): Promise<NotificationItem[]> {
    return request<NotificationItem[]>(`/api/beneficiaries/${beneficiaryId}/notifications`);
  },
  markNotificationRead(notificationId: number) {
    return request<{ status: string }>(`/api/notifications/${notificationId}/read`, {
      method: 'PATCH',
    });
  },

  // Bookings
  createBooking(data: {
    beneficiary_id?: number;
    slot_id: number;
    items: { ration_item_id: number; requested_quantity: number }[];
    idempotency_key?: string;
  }): Promise<Booking> {
    return request<Booking>('/api/bookings/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  getBookingByReference(ref: string): Promise<Booking> {
    return request<Booking>(`/api/bookings/reference/${encodeURIComponent(ref.trim())}`);
  },
  listAllBookings(status?: string, dateStr?: string): Promise<Booking[]> {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (dateStr) params.append('date', dateStr);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<Booking[]>(`/api/bookings/${query}`);
  },
  regenerateOtp(bookingId: number): Promise<{ booking_id: number; booking_reference: string; pickup_otp: string; pickup_otp_expires_at: string }> {
    return request(`/api/bookings/${bookingId}/regenerate-otp`, { method: 'POST' });
  },
  rescheduleBooking(bookingId: number, newSlotId: number): Promise<Booking> {
    return request<Booking>(`/api/bookings/${bookingId}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({ new_slot_id: newSlotId }),
    });
  },
  updatePreparationStatus(bookingId: number, status: string): Promise<Booking> {
    return request<Booking>(`/api/bookings/${bookingId}/preparation`, {
      method: 'PATCH',
      body: JSON.stringify({ preparation_status: status }),
    });
  },
  verifyBooking(bookingId: number, otp: string): Promise<{ status: string; message: string }> {
    return request<{ status: string; message: string }>(`/api/bookings/${bookingId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ collection_otp: otp.trim() }),
    });
  },
  completePickup(
    bookingId: number,
    options?: { notes?: string; handed_items?: { ration_item_id: number; delivered_quantity: number }[] }
  ): Promise<Booking> {
    return request<Booking>(`/api/bookings/${bookingId}/pickup`, {
      method: 'PATCH',
      body: JSON.stringify(options || {}),
    });
  },
  cancelBooking(bookingId: number, reason: string): Promise<Booking> {
    return request<Booking>(`/api/bookings/${bookingId}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({ cancellation_reason: reason }),
    });
  },

  // Admin & Staff
  loginAdmin(username: string, password: string) {
    return request<{ access_token: string; expires_at: string; user: any }>('/api/admins/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },
  logoutServer() {
    return request<{ status: string }>('/api/admins/logout', { method: 'POST' });
  },
  getDashboardSummary(): Promise<DashboardSummary> {
    return request<DashboardSummary>('/api/reports/dashboard');
  },
  getReconciliation(): Promise<ReconciliationItem[]> {
    return request<ReconciliationItem[]>('/api/reports/reconciliation');
  },
  getSlotOccupancy(): Promise<SlotOccupancyItem[]> {
    return request<SlotOccupancyItem[]>('/api/reports/slot-occupancy');
  },
  getItemDistribution(): Promise<ItemDistributionItem[]> {
    return request<ItemDistributionItem[]>('/api/reports/item-distribution');
  },
  getAuditLogs(): Promise<AuditLog[]> {
    return request<AuditLog[]>('/api/reports/audit-logs');
  },
  async downloadDistributionCsv(): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/reports/export-csv`, {
      headers: getAuthHeader(),
    });
    if (!res.ok) {
      throw new Error(`Export failed (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `distribution_report_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // Voice Assistant
  getVoiceConfig(): Promise<VoiceConfig> {
    return request<VoiceConfig>('/api/voice/config');
  },
  initVoiceSession(lang: string = 'ta') {
    return request<{
      session_token: string;
      language: string;
      is_verified: boolean;
      is_simulator: boolean;
      welcome_message: string;
    }>('/api/voice/session', {
      method: 'POST',
      body: JSON.stringify({ language: lang }),
    });
  },
  verifyVoiceSession(sessionToken: string, rationCard: string, phone: string) {
    return request<{
      verified: boolean;
      session_token: string;
      language: string;
      beneficiary_name?: string;
      masked_card?: string;
      message: string;
    }>('/api/voice/verify', {
      method: 'POST',
      body: JSON.stringify({
        session_token: sessionToken,
        ration_card_number: rationCard,
        phone_number: phone,
      }),
    });
  },
  processVoiceUtterance(sessionToken: string, transcript: string, lang?: string) {
    return request<{
      session_token: string;
      language: string;
      assistant_speech: string;
      detected_intent: string;
      state: string;
      is_verified: boolean;
      action_taken?: string;
      booking_reference?: string;
      data?: any;
    }>('/api/voice/process', {
      method: 'POST',
      body: JSON.stringify({
        session_token: sessionToken,
        user_transcript: transcript,
        language: lang,
      }),
    });
  },
};
