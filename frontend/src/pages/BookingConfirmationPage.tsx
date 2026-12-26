import React from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { Booking } from '../types';
import {
  CheckCircle, Calendar, Clock, MapPin, Printer, ArrowRight,
  ShieldAlert, KeyRound, QrCode
} from 'lucide-react';

export const BookingConfirmationPage: React.FC = () => {
  const { t, language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const booking = location.state?.booking as Booking | undefined;

  if (!booking) {
    return (
      <div className="max-w-md mx-auto my-16 text-center px-4">
        <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <p className="text-stone-600 font-medium">
            {language === 'ta' ? 'முன்பதிவு விவரங்கள் எதுவும் கிடைக்கவில்லை.' : 'No active booking data found in session.'}
          </p>
          <Link
            to="/my-bookings"
            className="inline-block bg-emerald-800 text-white px-5 py-2.5 rounded-xl font-bold text-sm"
          >
            {t.myBookings}
          </Link>
        </div>
      </div>
    );
  }

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-2xl mx-auto my-8 px-4 sm:px-6">
      <div className="bg-white rounded-3xl border border-stone-200 shadow-xl overflow-hidden print:border-none print:shadow-none">
        {/* Success Header */}
        <div className="bg-emerald-800 text-white p-8 text-center space-y-2">
          <div className="w-16 h-16 bg-emerald-700/80 rounded-full flex items-center justify-center mx-auto mb-2 shadow-inner">
            <CheckCircle className="w-10 h-10 text-emerald-200" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{t.confirmedTitle}</h1>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-md mx-auto">
            {t.confirmedSubtitle}
          </p>
        </div>

        {/* Core Pass Information */}
        <div className="p-6 sm:p-8 space-y-6">
          {/* Reference & Pickup OTP Highlight Card */}
          <div className="bg-amber-500/10 border-2 border-amber-300 rounded-2xl p-5 text-center space-y-3">
            <div>
              <span className="text-xs text-stone-500 uppercase font-bold tracking-wider">{t.bookingRef}</span>
              <div className="text-xl sm:text-2xl font-black font-mono text-stone-900 mt-0.5">
                {booking.booking_reference}
              </div>
            </div>

            {booking.pickup_otp && (
              <div className="pt-3 border-t border-amber-200/80">
                <span className="text-xs text-amber-900 font-bold block mb-1 flex items-center justify-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-amber-700" />
                  {t.pickupOtp}
                </span>
                <div className="text-3xl sm:text-4xl font-black font-mono tracking-widest text-emerald-950 bg-white py-2 px-4 rounded-xl border border-amber-300 inline-block shadow-sm">
                  {booking.pickup_otp}
                </div>
                <p className="text-xs text-stone-600 mt-2">
                  {t.keepOtpSafe}
                </p>
              </div>
            )}
          </div>

          {/* Appointment Schedule Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-stone-50 p-4 rounded-xl border border-stone-100">
            <div className="space-y-1">
              <span className="text-xs text-stone-500 block uppercase font-bold flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-emerald-700" />
                {t.collectionTime}
              </span>
              <span className="font-bold text-stone-900 block text-base">
                {booking.collection_date || 'Scheduled Date'}
              </span>
              <span className="text-xs text-emerald-800 font-semibold block">
                {booking.slot_time || 'Assigned Time'}
              </span>
            </div>

            <div className="space-y-1">
              <span className="text-xs text-stone-500 block uppercase font-bold flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-rose-600" />
                {t.collectionShop}
              </span>
              <span className="font-bold text-stone-900 block text-sm">
                Fair Price Shop #042
              </span>
              <span className="text-xs text-stone-500 block">
                12 Anna Nagar West, Chennai
              </span>
            </div>
          </div>

          {/* Reserved Items Table */}
          <div>
            <h3 className="text-sm font-bold text-stone-800 uppercase mb-2">
              {language === 'ta' ? 'ஒதுக்கப்பட்ட பொருட்கள்' : 'Reserved Items'}
            </h3>
            <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
              {booking.items.map(item => (
                <div key={item.id} className="p-3 bg-white flex justify-between items-center text-sm">
                  <span className="font-bold text-stone-900">{item.ration_item_name}</span>
                  <span className="font-black text-emerald-800 font-mono">
                    {item.requested_quantity} {item.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-4 flex flex-col sm:flex-row gap-3 print:hidden">
            <button
              onClick={handlePrint}
              className="flex-1 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-3 rounded-xl transition text-sm flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4 text-stone-600" />
              <span>{t.print}</span>
            </button>

            <Link
              to="/my-bookings"
              className="flex-1 bg-emerald-800 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl transition text-sm flex items-center justify-center gap-2 text-center shadow"
            >
              <span>{t.myBookings}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
