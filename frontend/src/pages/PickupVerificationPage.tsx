import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Booking } from '../types';
import {
  KeyRound, Search, CheckCircle2, AlertCircle, ShieldCheck,
  Package, User, Clock, ArrowRight, ShieldAlert, Sparkles
} from 'lucide-react';

export const PickupVerificationPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const location = useLocation();

  const [bookingRefInput, setBookingRefInput] = useState('');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Auto-fill booking reference if passed in route state
  useEffect(() => {
    if (location.state?.bookingRef) {
      setBookingRefInput(location.state.bookingRef);
      handleLookup(location.state.bookingRef);
    }
  }, [location.state]);

  const handleLookup = async (refToLookup?: string) => {
    const ref = (refToLookup || bookingRefInput).trim();
    if (!ref) {
      setError('Please enter a booking reference.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await api.getBookingByReference(ref);
      setBooking(res);
    } catch (err: any) {
      setBooking(null);
      setError(`Booking '${ref}' not found or invalid.`);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!booking || !otpInput.trim()) {
      setError('Please enter the 6-digit pickup code.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await api.verifyBooking(booking.id, otpInput.trim());
      setSuccessMsg(t.verificationSuccess);
      // Refresh booking details
      const updated = await api.getBookingByReference(booking.booking_reference);
      setBooking(updated);
    } catch (err: any) {
      setError(err.message || 'Verification failed. Invalid code.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteHandover = async () => {
    if (!booking) return;

    setLoading(true);
    setError(null);

    try {
      const updated = await api.completePickup(booking.id);
      setBooking(updated);
      setSuccessMsg(t.handoverComplete);
    } catch (err: any) {
      setError(err.message || 'Failed to complete handover.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="bg-amber-500/10 border-2 border-amber-300 p-6 rounded-3xl space-y-2">
        <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4 text-amber-700" />
          <span>Authorized Shop Staff Verification Desk</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">
          {t.pickupDeskTitle}
        </h1>
        <p className="text-xs sm:text-sm text-stone-600">
          {t.pickupDeskSubtitle}
        </p>
      </div>

      {/* Booking Lookup Form */}
      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
        <label className="block text-xs font-bold text-stone-700 uppercase">
          {t.enterBookingRef}
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={bookingRefInput}
              onChange={e => setBookingRefInput(e.target.value.toUpperCase())}
              placeholder="e.g. BK-20261027-CDCD"
              className="w-full px-4 py-3 border border-stone-300 rounded-xl text-sm font-mono uppercase focus:ring-2 focus:ring-amber-500 focus:outline-none"
            />
            <Search className="w-4 h-4 text-stone-400 absolute right-3 top-3.5" />
          </div>
          <button
            type="button"
            onClick={() => handleLookup()}
            disabled={loading || !bookingRefInput.trim()}
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-6 py-3 rounded-xl transition text-sm shadow disabled:opacity-50"
          >
            {loading ? t.loading : t.lookupBooking}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 p-4 rounded-xl text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <span className="font-bold">{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-xl text-emerald-900 text-sm flex items-start gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <span className="font-bold">{successMsg}</span>
        </div>
      )}

      {/* Booking Details & Handover Stepper */}
      {booking && (
        <div className="bg-white rounded-3xl border border-stone-200 shadow-md p-6 sm:p-8 space-y-6">
          {/* Status Bar */}
          <div className="flex flex-wrap justify-between items-center gap-4 border-b border-stone-100 pb-4">
            <div>
              <span className="text-xs text-stone-400 font-mono block">Booking Ref:</span>
              <span className="text-xl font-bold font-mono text-stone-900">{booking.booking_reference}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                booking.verification_status === 'VERIFIED'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}>
                {booking.verification_status === 'VERIFIED' ? '✓ Identity Verified' : '⚠ Verification Pending'}
              </span>

              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                booking.status === 'COMPLETED'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-stone-100 text-stone-800'
              }`}>
                Status: {booking.status}
              </span>
            </div>
          </div>

          {/* Beneficiary & Slot Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-stone-50 p-4 rounded-2xl border border-stone-100">
            <div className="space-y-1">
              <span className="text-stone-400 uppercase font-bold flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-stone-600" />
                Beneficiary
              </span>
              <span className="font-bold text-stone-900 text-sm block">
                {booking.beneficiary_name || `Beneficiary #${booking.beneficiary_id}`}
              </span>
              <span className="text-stone-500 font-mono block">
                Ration Card: {booking.beneficiary_ration_card || '****'}
              </span>
            </div>

            <div className="space-y-1">
              <span className="text-stone-400 uppercase font-bold flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-stone-600" />
                Appointment Window
              </span>
              <span className="font-bold text-stone-900 text-sm block">
                {booking.collection_date}
              </span>
              <span className="text-emerald-800 font-semibold block">
                {booking.slot_time}
              </span>
            </div>
          </div>

          {/* Reserved Items to Hand Over */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-stone-700 uppercase flex items-center gap-1.5">
              <Package className="w-4 h-4 text-emerald-700" />
              <span>Reserved Items For Handover ({booking.items.length})</span>
            </h3>
            <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
              {booking.items.map(item => (
                <div key={item.id} className="p-3 bg-white flex justify-between items-center text-sm">
                  <span className="font-bold text-stone-900">{item.ration_item_name}</span>
                  <span className="font-black text-emerald-900 font-mono">{item.requested_quantity} {item.unit}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Handover Workflow */}
          {booking.status === 'COMPLETED' ? (
            <div className="bg-emerald-50 border border-emerald-300 p-6 rounded-2xl text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
              <h4 className="font-extrabold text-emerald-950 text-base">
                Delivery Already Completed
              </h4>
              <p className="text-xs text-emerald-800">
                Completed At: {booking.pickup_completed_at ? new Date(booking.pickup_completed_at).toLocaleString() : 'Recorded'}
              </p>
              <p className="text-xs text-stone-500">
                Physical stock was already deducted and confirmation sent to beneficiary.
              </p>
            </div>
          ) : (
            <div className="space-y-6 pt-4 border-t border-stone-100">
              {/* STEP A: Enter Pickup Verification OTP */}
              {booking.verification_status !== 'VERIFIED' ? (
                <div className="bg-amber-50 p-5 rounded-2xl border border-amber-200 space-y-3">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase">
                    <KeyRound className="w-4 h-4 text-amber-700" />
                    <span>Step 1: Enter Beneficiary's 6-Digit Code</span>
                  </div>
                  <p className="text-xs text-stone-600">
                    Ask the beneficiary for their single-use collection code shown on their booking confirmation or SMS.
                  </p>

                  <div className="flex gap-2 max-w-sm">
                    <input
                      type="text"
                      maxLength={6}
                      value={otpInput}
                      onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit code"
                      className="px-4 py-2.5 border border-amber-300 rounded-xl text-lg font-mono tracking-widest text-center focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={loading || otpInput.length !== 6}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition shadow disabled:opacity-50"
                    >
                      {loading ? t.loading : t.verifyCodeBtn}
                    </button>
                  </div>
                </div>
              ) : (
                /* STEP B: Confirm Handover & Complete Delivery */
                <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-300 space-y-4">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                    <ShieldCheck className="w-5 h-5 text-emerald-700" />
                    <span>Step 2: Complete Physical Handover</span>
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Identity is verified. Physically hand over the prepared items to the beneficiary, then click the button below. Physical inventory will be deducted and an instant confirmation notification will be sent.
                  </p>

                  <button
                    type="button"
                    onClick={handleCompleteHandover}
                    disabled={loading}
                    className="w-full bg-emerald-800 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-xl transition text-sm flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                    <span>{loading ? t.loading : t.confirmHandoverBtn}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
