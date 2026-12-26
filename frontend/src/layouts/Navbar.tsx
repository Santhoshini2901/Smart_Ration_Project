import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { useSystemStatus } from '../contexts/SystemStatusContext';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Globe,
  HelpCircle,
  LogOut,
  Menu,
  Package,
  PhoneCall,
  Shield,
  Store,
  X,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const { user, role, logout, quickDemoLogin } = useAuth();
  const { status, backendReachable } = useSystemStatus();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const isActive = (path: string) => location.pathname === path;
  const verifiedPhone = status?.integrations.telephony.verified_phone_number || '';
  const isStaff =
    role === 'staff' ||
    role === 'manager' ||
    role === 'admin' ||
    role === 'district_officer' ||
    role === 'auditor';

  const handleDemoSwitch = async (target: 'beneficiary' | 'staff' | 'admin') => {
    try {
      setSwitching(true);
      await quickDemoLogin(target);
      setMobileOpen(false);
      if (target === 'beneficiary') navigate('/dashboard');
      else navigate('/admin');
    } catch (err: any) {
      alert(err.message || 'Demo sign-in failed. Make sure the backend is running and seeded.');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <header className="bg-emerald-900 text-white shadow-md sticky top-0 z-50">
      {/* Top Status Bar */}
      <div className="bg-emerald-950 px-4 py-1.5 text-xs border-b border-emerald-800 flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-medium ${
              backendReachable ? 'bg-emerald-800 text-emerald-100' : 'bg-rose-800 text-rose-100'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                backendReachable ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
              }`}
            />
            {backendReachable
              ? status?.offline_demo_mode
                ? t.offlineMode
                : 'Connected'
              : language === 'ta'
              ? 'சர்வர் இணைப்பு இல்லை'
              : 'Backend Offline'}
          </span>
          <span className="text-emerald-300 hidden sm:inline">
            • {language === 'ta' ? 'மாதிரி தரவு (அரசு தரவு அல்ல)' : 'Synthetic demo data'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Link
            to="/voice"
            className="flex items-center gap-1 text-amber-300 hover:text-amber-200 font-medium"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {verifiedPhone
                ? `${language === 'ta' ? 'உதவி எண்' : 'Helpline'}: ${verifiedPhone}`
                : t.helplineNumber}
            </span>
          </Link>

          {status?.offline_demo_mode && (
            <div className="hidden sm:flex items-center gap-1 bg-emerald-900/80 px-2 py-0.5 rounded border border-emerald-700">
              <span className="text-emerald-300 font-medium mr-1">Demo:</span>
              <button
                disabled={switching}
                onClick={() => handleDemoSwitch('beneficiary')}
                className={`px-1.5 py-0.5 rounded ${
                  role === 'beneficiary' ? 'bg-emerald-600 text-white font-bold' : 'text-emerald-300 hover:text-white'
                }`}
              >
                Citizen
              </button>
              <span className="text-emerald-600">|</span>
              <button
                disabled={switching}
                onClick={() => handleDemoSwitch('staff')}
                className={`px-1.5 py-0.5 rounded ${
                  role === 'staff' ? 'bg-amber-600 text-white font-bold' : 'text-emerald-300 hover:text-white'
                }`}
              >
                Staff
              </button>
              <span className="text-emerald-600">|</span>
              <button
                disabled={switching}
                onClick={() => handleDemoSwitch('admin')}
                className={`px-1.5 py-0.5 rounded ${
                  role === 'admin' ? 'bg-indigo-600 text-white font-bold' : 'text-emerald-300 hover:text-white'
                }`}
              >
                Admin
              </button>
            </div>
          )}

          <button
            onClick={() => setLanguage(language === 'ta' ? 'en' : 'ta')}
            className="flex items-center gap-1 bg-white text-emerald-950 px-2.5 py-0.5 rounded font-bold hover:bg-emerald-100 transition shadow-sm text-xs"
            aria-label="Switch Language"
          >
            <Globe className="w-3.5 h-3.5" />
            {language === 'ta' ? 'English' : 'தமிழ்'}
          </button>
        </div>
      </div>

      {/* Main Nav */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link to="/" className="flex items-center gap-3 group min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-700 flex items-center justify-center text-white shadow-inner border border-emerald-600 group-hover:bg-emerald-600 transition shrink-0">
              <Store className="w-6 h-6 text-amber-300" />
            </div>
            <div className="min-w-0">
              <span className="text-base sm:text-lg font-bold tracking-tight block leading-tight text-emerald-50 truncate">
                {t.appTitle}
              </span>
              <span className="text-[11px] text-emerald-300 block truncate">
                {t.appSubtitle}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            <Link
              to="/stock"
              className={`px-3 py-2 rounded-md text-sm font-medium transition flex items-center gap-1.5 ${
                isActive('/stock') ? 'bg-emerald-800 text-white' : 'text-emerald-100 hover:bg-emerald-800/60'
              }`}
            >
              <Package className="w-4 h-4 text-emerald-300" />
              {t.checkAvailability}
            </Link>

            <Link
              to="/book"
              className={`px-3 py-2 rounded-md text-sm font-medium transition flex items-center gap-1.5 ${
                isActive('/book') ? 'bg-emerald-800 text-white' : 'text-emerald-100 hover:bg-emerald-800/60'
              }`}
            >
              <Calendar className="w-4 h-4 text-amber-300" />
              {t.bookRation}
            </Link>

            <Link
              to="/my-bookings"
              className={`px-3 py-2 rounded-md text-sm font-medium transition flex items-center gap-1.5 ${
                isActive('/my-bookings') ? 'bg-emerald-800 text-white' : 'text-emerald-100 hover:bg-emerald-800/60'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              {t.myBookings}
            </Link>

            <Link
              to="/voice"
              className={`px-3 py-2 rounded-md text-sm font-medium transition flex items-center gap-1.5 ${
                isActive('/voice') ? 'bg-emerald-800 text-white' : 'text-emerald-100 hover:bg-emerald-800/60'
              }`}
            >
              <PhoneCall className="w-4 h-4 text-amber-400" />
              {t.voiceHelpline}
            </Link>

            <Link
              to="/help"
              className={`p-2 rounded-md transition ${
                isActive('/help') ? 'bg-emerald-800 text-white' : 'text-emerald-200 hover:bg-emerald-800/60'
              }`}
              title={t.help}
              aria-label={t.help}
            >
              <HelpCircle className="w-5 h-5" />
            </Link>

            <Link
              to="/notifications"
              className={`p-2 rounded-md transition ${
                isActive('/notifications') ? 'bg-emerald-800 text-white' : 'text-emerald-200 hover:bg-emerald-800/60'
              }`}
              title={t.notifications}
              aria-label={t.notifications}
            >
              <Bell className="w-5 h-5" />
            </Link>

            <div className="h-5 w-px bg-emerald-700 mx-1.5" />

            {isStaff ? (
              <Link
                to="/admin"
                className={`px-3 py-2 rounded-md text-sm font-semibold transition flex items-center gap-1.5 ${
                  location.pathname.startsWith('/admin')
                    ? 'bg-amber-500 text-stone-950 font-bold'
                    : 'bg-amber-600/90 text-white hover:bg-amber-500'
                }`}
              >
                <Shield className="w-4 h-4" />
                {role === 'staff' ? 'Staff Desk' : 'Admin Desk'}
              </Link>
            ) : (
              <Link
                to="/admin/login"
                className="px-3 py-2 rounded-md text-xs font-medium text-emerald-200 hover:text-white hover:bg-emerald-800/40 transition"
              >
                {t.adminPortal}
              </Link>
            )}

            {user ? (
              <button
                onClick={logout}
                className="p-2 ml-1 text-emerald-200 hover:text-rose-300 transition"
                title={t.logout}
                aria-label={t.logout}
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <Link
                to="/login"
                className="px-3 py-1.5 ml-1 rounded-md text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white transition"
              >
                {t.login}
              </Link>
            )}
          </nav>

          {/* Mobile Hamburger Button */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden p-2 rounded-md text-emerald-100 hover:bg-emerald-800 transition"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-emerald-950 border-t border-emerald-800 px-4 py-4 space-y-2 text-sm">
          <Link to="/stock" onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-emerald-800">
            {t.checkAvailability}
          </Link>
          <Link to="/book" onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-emerald-800">
            {t.bookRation}
          </Link>
          <Link to="/my-bookings" onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-emerald-800">
            {t.myBookings}
          </Link>
          <Link to="/notifications" onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-emerald-800">
            {t.notifications}
          </Link>
          <Link to="/voice" onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-emerald-800">
            {t.voiceHelpline}
          </Link>
          <Link to="/help" onClick={() => setMobileOpen(false)} className="block py-2 px-3 rounded-lg hover:bg-emerald-800">
            {t.help}
          </Link>
          <div className="border-t border-emerald-800 pt-2 mt-2 flex flex-wrap gap-2">
            {isStaff ? (
              <Link to="/admin" onClick={() => setMobileOpen(false)} className="bg-amber-500 text-stone-950 font-bold px-3 py-2 rounded-lg text-xs">
                {role === 'staff' ? 'Staff Desk' : 'Admin Desk'}
              </Link>
            ) : (
              <Link to="/admin/login" onClick={() => setMobileOpen(false)} className="bg-emerald-800 px-3 py-2 rounded-lg text-xs">
                {t.adminPortal}
              </Link>
            )}
            {user ? (
              <button onClick={() => { logout(); setMobileOpen(false); }} className="bg-rose-700 px-3 py-2 rounded-lg text-xs font-bold">
                {t.logout}
              </button>
            ) : (
              <Link to="/login" onClick={() => setMobileOpen(false)} className="bg-emerald-700 px-3 py-2 rounded-lg text-xs font-bold">
                {t.login}
              </Link>
            )}
          </div>
          {status?.offline_demo_mode && (
            <div className="border-t border-emerald-800 pt-2 flex flex-wrap gap-2 text-xs">
              <span className="text-emerald-300 w-full">Quick Demo Sign-In:</span>
              <button onClick={() => handleDemoSwitch('beneficiary')} className="bg-emerald-700 px-2.5 py-1 rounded">Citizen</button>
              <button onClick={() => handleDemoSwitch('staff')} className="bg-amber-600 px-2.5 py-1 rounded">Staff</button>
              <button onClick={() => handleDemoSwitch('admin')} className="bg-indigo-600 px-2.5 py-1 rounded">Admin</button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
