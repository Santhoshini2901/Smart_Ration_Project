import React, { useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSystemStatus } from '../contexts/SystemStatusContext';
import { Database, Globe, MessageSquare, Phone, RefreshCw, Shield } from 'lucide-react';

export const SystemSettingsPage: React.FC = () => {
  const { t } = useLanguage();
  const { status, backendReachable, refreshStatus } = useSystemStatus();

  useEffect(() => {
    refreshStatus();
  }, []);

  const tel = status?.integrations.telephony;
  const sms = status?.integrations.sms;
  const gov = status?.integrations.government_api;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex justify-between items-start gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.systemSettings}</h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Live integration status (never reports an unconfigured provider as active)
          </p>
        </div>
        <button
          onClick={refreshStatus}
          className="bg-stone-100 hover:bg-stone-200 text-stone-700 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {!backendReachable && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
          Backend API is unreachable. Start FastAPI on port 8000.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-2 text-stone-900 font-bold text-base">
            <Phone className="w-5 h-5 text-amber-600" />
            <span>Telephony & Voice Helpline</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Provider:</span>
            <span className="font-mono font-bold">{(tel?.provider || 'mock').toUpperCase()}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Status:</span>
            <span
              className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                tel?.status === 'configured'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {tel?.status === 'configured' ? 'Live Configured' : 'Not Configured (Simulator Only)'}
            </span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Verified Number:</span>
            <span className="font-mono font-bold text-stone-900">
              {tel?.verified_phone_number || 'None configured'}
            </span>
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed">
            Real public calls require a purchased Twilio/Exotel number, HTTPS webhook URL, and credentials in <code>backend/.env</code>.
          </p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-2 text-stone-900 font-bold text-base">
            <Database className="w-5 h-5 text-emerald-700" />
            <span>Database Profile</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Active Engine:</span>
            <span className="font-mono font-bold uppercase">{status?.database.engine || 'sqlite'}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Status:</span>
            <span className="font-bold text-emerald-800 uppercase">{status?.database.status || 'unknown'}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Timezone:</span>
            <span className="font-mono font-bold">{status?.timezone || 'Asia/Kolkata'}</span>
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed">
            SQLite runs offline with zero setup. Switch <code>DATABASE_URL</code> to PostgreSQL for production multi-user concurrency.
          </p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-2 text-stone-900 font-bold text-base">
            <MessageSquare className="w-5 h-5 text-indigo-600" />
            <span>SMS / Notifications</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Channel Mode:</span>
            <span className="font-bold text-stone-900">{sms?.status === 'configured' ? 'External SMS Configured' : 'In-App Only (Offline)'}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Delivery Trigger:</span>
            <span className="font-bold">Post-Handover Commit Only</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-2 text-stone-900 font-bold text-base">
            <Globe className="w-5 h-5 text-rose-600" />
            <span>Government API Integration</span>
          </div>
          <div className="flex justify-between py-2 border-b border-stone-100">
            <span className="text-stone-500">Status:</span>
            <span className="bg-stone-100 text-stone-700 px-2 py-0.5 rounded-full font-bold text-[11px]">
              {gov?.status === 'connected' ? 'Connected' : 'Not Connected'}
            </span>
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed flex items-start gap-1.5">
            <Shield className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
            <span>{gov?.note || 'Official government databases are never connected automatically.'}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
