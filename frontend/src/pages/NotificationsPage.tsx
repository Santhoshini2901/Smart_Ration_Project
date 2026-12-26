import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { NotificationItem } from '../types';
import { AlertCircle, Bell, Calendar, CheckCircle2, RefreshCw, User } from 'lucide-react';

export const NotificationsPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { user, quickDemoLogin } = useAuth();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = () => {
    if (!user || user.role !== 'beneficiary') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getBeneficiaryNotifications(user.id)
      .then((res) => setNotifications(res))
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchNotifications();
  }, [user]);

  const handleMarkRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!user || user.role !== 'beneficiary') {
    return (
      <div className="max-w-md mx-auto my-16 text-center px-4">
        <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-sm space-y-4">
          <div className="w-12 h-12 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center mx-auto">
            <User className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-stone-900">{t.notifications}</h2>
          <p className="text-xs text-stone-600">
            {language === 'ta'
              ? 'உங்கள் அறிவிப்புகளை பார்க்க பயனாளர் கணக்கில் உள்நுழையவும்.'
              : 'Sign in as a beneficiary to view your private notifications.'}
          </p>
          <div className="flex flex-col gap-2">
            <button
              onClick={() => quickDemoLogin('beneficiary')}
              className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-sm"
            >
              Demo Citizen Sign-In
            </button>
            <Link to="/login" className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-2.5 rounded-xl text-sm">
              {t.login}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.notifications}</h1>
          <p className="text-sm text-stone-500 mt-1">
            {language === 'ta'
              ? 'முன்பதிவு மற்றும் விநியோக அறிவிப்புகள் (இணையம் தேவையில்லை)'
              : 'In-app transaction notifications (SMS channel only reports sent when configured)'}
          </p>
        </div>

        <button
          onClick={fetchNotifications}
          className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-2 rounded-xl transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{language === 'ta' ? 'புதுப்பி' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-stone-500">{t.loading}</div>
      ) : notifications.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200 text-stone-500 space-y-2">
          <Bell className="w-12 h-12 mx-auto text-stone-300" />
          <p className="font-bold text-stone-700">
            {language === 'ta' ? 'புதிய அறிவிப்புகள் எதுவும் இல்லை.' : 'No notifications yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => {
            const isCompleted = n.notification_type === 'COLLECTION_COMPLETED';
            const isCancelled = n.notification_type === 'BOOKING_CANCELLED';

            return (
              <div
                key={n.id}
                className={`p-5 rounded-2xl border transition bg-white shadow-sm flex items-start gap-4 ${
                  n.is_read ? 'opacity-80 border-stone-200' : 'border-emerald-300'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isCompleted
                      ? 'bg-emerald-100 text-emerald-800'
                      : isCancelled
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : isCancelled ? (
                    <AlertCircle className="w-5 h-5" />
                  ) : (
                    <Calendar className="w-5 h-5" />
                  )}
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap justify-between items-baseline gap-2">
                    <h3 className="font-bold text-stone-900 text-sm">
                      {language === 'ta' ? n.title_ta : n.title_en}
                    </h3>
                    <span className="text-[11px] text-stone-400 font-mono">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {language === 'ta' ? n.message_ta : n.message_en}
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="bg-stone-100 text-stone-600 px-2 py-0.5 rounded font-mono">
                        {n.channel.toUpperCase()}
                      </span>
                      <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded font-bold">
                        {n.status}
                      </span>
                    </div>
                    {!n.is_read && (
                      <button
                        onClick={() => handleMarkRead(n.id)}
                        className="text-emerald-800 font-bold hover:underline"
                      >
                        {language === 'ta' ? 'படித்ததாக குறி' : 'Mark as read'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
