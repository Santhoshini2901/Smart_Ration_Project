import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Booking } from '../types';
import {
  Calendar, Clock, CheckCircle, XCircle, AlertCircle,
  RefreshCw, Package, ArrowRight, User
} from 'lucide-react';

export const MyBookingsPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { user, quickDemoLogin } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const fetchBookings = () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api.getBeneficiaryBookings(user.id)
      .then(res => setBookings(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchBookings();
  }, [user]);

  const handleCancel = async (bookingId: number) => {
    if (!window.confirm(t.cancelConfirmPrompt)) return;

    try {
      setCancellingId(bookingId);
      await api.cancelBooking(bookingId, "Cancelled by beneficiary");
      fetchBookings();
    } catch (err: any) {
      alert(`Cancellation failed: ${err.message}`);
    } finally {
      setCancellingId(null);
    }
  };

  const handleGetFreshOtp = async (booking: Booking) => {
    try {
      const otpRes = await api.regenerateOtp(booking.id);
      navigate('/booking-confirmation', {
        state: {
          booking: {
            ...booking,
            pickup_otp: otpRes.pickup_otp,
            pickup_otp_expires_at: otpRes.pickup_otp_expires_at,
          },
        },
      });
    } catch (err: any) {
      alert(`Could not generate pickup code: ${err.message}`);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-16 text-center px-4">
        <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <div className="w-12 h-12 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center mx-auto">
            <User className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-stone-900">{t.login}</h2>
          <p className="text-xs text-stone-600">
            {language === 'ta' ? 'உங்கள் முன்பதிவுகளைக் காண உள்நுழையவும்.' : 'Please sign in to view your ration bookings and collection passes.'}
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <button
              onClick={() => quickDemoLogin('beneficiary')}
              className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-sm transition"
            >
              Sign In As Demo Beneficiary
            </button>
            <Link
              to="/login"
              className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-2.5 rounded-xl text-sm transition"
            >
              {t.login}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const upcomingBookings = bookings.filter(b => b.status === 'CONFIRMED' || b.status === 'PREPARED' || b.status === 'VERIFIED');
  const pastBookings = bookings.filter(b => b.status === 'COMPLETED' || b.status === 'CANCELLED');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Page Title */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.myBookingsTitle}</h1>
          <p className="text-sm text-stone-500 mt-1">
            {language === 'ta' ? `பயனாளர்: ${user.name}` : `Beneficiary: ${user.name}`}
          </p>
        </div>

        <button
          onClick={fetchBookings}
          className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-2 rounded-xl transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{language === 'ta' ? 'புதுப்பி' : 'Refresh'}</span>
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-stone-500">{t.loading}</div>
      ) : (
        <div className="space-y-8">
          {/* Upcoming Section */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-700" />
              <span>{t.upcomingBookings} ({upcomingBookings.length})</span>
            </h2>

            {upcomingBookings.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl border border-stone-200 text-center text-stone-500 space-y-3">
                <p className="text-sm font-medium">{language === 'ta' ? 'தற்போது வரவிருக்கும் முன்பதிவுகள் எதுவும் இல்லை.' : 'No active upcoming appointments found.'}</p>
                <Link
                  to="/book"
                  className="inline-block bg-emerald-800 text-white px-4 py-2 rounded-xl font-bold text-xs shadow"
                >
                  {t.bookRation}
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {upcomingBookings.map(b => (
                  <div key={b.id} className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-4 hover:border-emerald-300 transition">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-xs text-stone-400 font-mono block">Ref: {b.booking_reference}</span>
                        <div className="text-base font-bold text-stone-900 mt-0.5">
                          {b.collection_date}
                        </div>
                        <div className="text-xs font-semibold text-emerald-800">
                          {b.slot_time}
                        </div>
                      </div>

                      <span className="bg-emerald-100 text-emerald-800 font-bold text-xs px-2.5 py-1 rounded-full">
                        {t[b.status as keyof typeof t] || b.status}
                      </span>
                    </div>

                    {/* Items */}
                    <div className="bg-stone-50 p-3 rounded-xl border border-stone-100 text-xs space-y-1">
                      <span className="font-bold text-stone-600 block mb-1">
                        {language === 'ta' ? 'ஒதுக்கப்பட்ட பொருட்கள்:' : 'Reserved Items:'}
                      </span>
                      {b.items.map(itm => (
                        <div key={itm.id} className="flex justify-between text-stone-800">
                          <span>{itm.ration_item_name}</span>
                          <span className="font-black text-emerald-900 font-mono">{itm.requested_quantity} {itm.unit}</span>
                        </div>
                      ))}
                    </div>

                    {/* Actions */}
                    <div className="flex justify-between items-center pt-2 border-t border-stone-100 text-xs">
                      <button
                        onClick={() => handleCancel(b.id)}
                        disabled={cancellingId === b.id}
                        className="text-rose-600 hover:text-rose-800 font-bold py-1 transition disabled:opacity-50"
                      >
                        {cancellingId === b.id ? t.loading : t.cancelBookingBtn}
                      </button>

                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => handleGetFreshOtp(b)}
                          className="text-amber-700 hover:text-amber-900 font-bold"
                        >
                          {language === 'ta' ? 'புதிய OTP' : 'Get Pickup OTP'}
                        </button>
                        <button
                          onClick={() => navigate('/booking-confirmation', { state: { booking: b } })}
                          className="text-emerald-800 hover:text-emerald-900 font-bold flex items-center gap-1 group"
                        >
                          <span>{language === 'ta' ? 'ரசீதை காண்க' : 'View Pass'}</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past Bookings Section */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-stone-600" />
              <span>{t.pastBookings} ({pastBookings.length})</span>
            </h2>

            {pastBookings.length === 0 ? (
              <p className="text-xs text-stone-400 italic">No past booking records found.</p>
            ) : (
              <div className="divide-y divide-stone-200 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
                {pastBookings.map(b => (
                  <div key={b.id} className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-stone-900 text-sm">{b.booking_reference}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                          b.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600'
                        }`}>
                          {t[b.status as keyof typeof t] || b.status}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500">
                        {b.collection_date} • {b.slot_time}
                      </p>
                      {b.cancellation_reason && (
                        <p className="text-xs text-rose-600 italic">Reason: {b.cancellation_reason}</p>
                      )}
                    </div>

                    <div className="text-right text-xs">
                      {b.items.map(i => (
                        <span key={i.id} className="inline-block bg-stone-100 text-stone-700 px-2 py-0.5 rounded ml-1 font-mono">
                          {i.ration_item_name}: {i.requested_quantity} {i.unit}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
