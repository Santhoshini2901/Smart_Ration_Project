import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { Booking, NotificationItem, RationItem } from '../types';
import { ArrowRight, Bell, Calendar, CheckCircle2, Package, PhoneCall } from 'lucide-react';

export const BeneficiaryDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [items, setItems] = useState<RationItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || user.role !== 'beneficiary') {
      setLoading(false);
      return;
    }
    Promise.all([
      api.getRationItems(),
      api.getBeneficiaryBookings(user.id),
      api.getBeneficiaryNotifications(user.id),
    ])
      .then(([it, bk, nt]) => {
        setItems(it);
        setBookings(bk);
        setNotifs(nt);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const upcoming = bookings.filter((b) =>
    ['CONFIRMED', 'PREPARED', 'VERIFIED'].includes(b.status)
  );
  const unreadCount = notifs.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-emerald-900 text-white p-6 rounded-3xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="text-xs text-emerald-300 font-semibold uppercase">
            {language === 'ta' ? 'பயனாளர் முகப்பு' : 'Beneficiary Dashboard'}
          </span>
          <h1 className="text-2xl font-bold mt-1">
            {language === 'ta' ? `வணக்கம், ${user?.name || ''}` : `Welcome, ${user?.name || ''}`}
          </h1>
          <p className="text-xs text-emerald-200 mt-1 font-mono">
            {user?.ration_card_number ? `Card: ${user.ration_card_number}` : ''}
          </p>
        </div>
        <Link
          to="/book"
          className="bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold px-5 py-2.5 rounded-xl text-sm flex items-center gap-2 transition shadow"
        >
          <Calendar className="w-4 h-4" />
          <span>{t.bookRation}</span>
        </Link>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/stock" className="bg-white p-4 rounded-2xl border border-stone-200 hover:border-emerald-400 transition space-y-1">
          <Package className="w-5 h-5 text-emerald-700" />
          <div className="font-bold text-sm text-stone-900">{t.checkAvailability}</div>
          <div className="text-xs text-stone-500">{items.length} items listed</div>
        </Link>
        <Link to="/my-bookings" className="bg-white p-4 rounded-2xl border border-stone-200 hover:border-emerald-400 transition space-y-1">
          <CheckCircle2 className="w-5 h-5 text-amber-600" />
          <div className="font-bold text-sm text-stone-900">{t.myBookings}</div>
          <div className="text-xs text-stone-500">{upcoming.length} upcoming</div>
        </Link>
        <Link to="/notifications" className="bg-white p-4 rounded-2xl border border-stone-200 hover:border-emerald-400 transition space-y-1">
          <Bell className="w-5 h-5 text-indigo-600" />
          <div className="font-bold text-sm text-stone-900">{t.notifications}</div>
          <div className="text-xs text-stone-500">{unreadCount} unread</div>
        </Link>
        <Link to="/voice" className="bg-white p-4 rounded-2xl border border-stone-200 hover:border-emerald-400 transition space-y-1">
          <PhoneCall className="w-5 h-5 text-emerald-700" />
          <div className="font-bold text-sm text-stone-900">{t.voiceHelpline}</div>
          <div className="text-xs text-stone-500">Tamil / English</div>
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-8 text-stone-500 text-sm">{t.loading}</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-stone-200 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-stone-900">{t.upcomingBookings}</h2>
              <Link to="/my-bookings" className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {upcoming.length === 0 ? (
              <p className="text-xs text-stone-500">
                {language === 'ta' ? 'வரவிருக்கும் முன்பதிவுகள் இல்லை.' : 'No upcoming bookings yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {upcoming.slice(0, 3).map((b) => (
                  <div key={b.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex justify-between items-center text-xs">
                    <div>
                      <div className="font-mono font-bold text-stone-900">{b.booking_reference}</div>
                      <div className="text-stone-500">{b.collection_date} • {b.slot_time}</div>
                    </div>
                    <span className="bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full">
                      {b.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-stone-200 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-stone-900">{t.notifications}</h2>
              <Link to="/notifications" className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {notifs.length === 0 ? (
              <p className="text-xs text-stone-500">
                {language === 'ta' ? 'அறிவிப்புகள் எதுவும் இல்லை.' : 'No notifications yet.'}
              </p>
            ) : (
              <div className="space-y-2">
                {notifs.slice(0, 3).map((n) => (
                  <div key={n.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-0.5">
                    <div className="font-bold text-stone-900">{language === 'ta' ? n.title_ta : n.title_en}</div>
                    <div className="text-stone-600">{language === 'ta' ? n.message_ta : n.message_en}</div>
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
