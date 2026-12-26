import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { DashboardSummary, RationItem, Booking } from '../types';
import {
  Users, Calendar, Clock, CheckCircle, Package, AlertTriangle,
  ArrowRight, ShieldCheck, KeyRound, Settings, FileText, RefreshCw
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { t, language } = useLanguage();
  const { user, role } = useAuth();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [items, setItems] = useState<RationItem[]>([]);
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = () => {
    setLoading(true);
    Promise.all([
      api.getDashboardSummary(),
      api.getRationItems(),
      api.listAllBookings()
    ])
      .then(([sumRes, itemRes, bookRes]) => {
        setSummary(sumRes);
        setItems(itemRes);
        setRecentBookings(bookRes.slice(0, 5));
      })
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const lowStockItems = items.filter(i => i.available_stock <= i.low_stock_threshold);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Welcome & Quick Links Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-stone-900 text-white p-6 rounded-3xl shadow-sm">
        <div>
          <span className="text-xs uppercase font-mono tracking-wider text-amber-400 font-bold">
            Shop Operations & Administration
          </span>
          <h1 className="text-2xl font-bold mt-1">
            Fair Price Shop #042 - Anna Nagar West
          </h1>
          <p className="text-xs text-stone-400 mt-0.5">
            Logged in as: <span className="font-bold text-white">{user?.name || 'Staff User'}</span> ({(role || 'guest').toUpperCase()})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/pickup"
            className="bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 transition shadow"
          >
            <KeyRound className="w-4 h-4" />
            <span>Pickup Verification Desk</span>
          </Link>

          <button
            onClick={fetchDashboardData}
            className="bg-stone-800 hover:bg-stone-700 text-stone-300 p-2.5 rounded-xl transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-stone-500">
            <span className="text-xs font-bold uppercase">{t.totalBeneficiaries}</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-3xl font-black text-stone-900">
            {summary?.total_beneficiaries ?? '--'}
          </div>
          <span className="text-xs text-emerald-700 font-medium block">Active in jurisdiction</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-stone-500">
            <span className="text-xs font-bold uppercase">{t.todayAppointments}</span>
            <Calendar className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-3xl font-black text-amber-700">
            {summary?.today_bookings ?? '--'}
          </div>
          <span className="text-xs text-stone-500 font-medium block">Scheduled slots today</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-stone-500">
            <span className="text-xs font-bold uppercase">{t.pendingPickups}</span>
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-3xl font-black text-indigo-700">
            {summary?.pending_pickups ?? '--'}
          </div>
          <span className="text-xs text-indigo-700 font-medium block">Awaiting collection</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-stone-500">
            <span className="text-xs font-bold uppercase">{t.completedCollections}</span>
            <CheckCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-black text-emerald-800">
            {summary?.completed_collections ?? '--'}
          </div>
          <span className="text-xs text-emerald-700 font-medium block">Recorded handovers</span>
        </div>
      </div>

      {/* Low Stock Alerts */}
      {lowStockItems.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl space-y-3">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <AlertTriangle className="w-5 h-5 text-amber-700" />
            <span>Low Stock Warning ({lowStockItems.length} items below threshold):</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {lowStockItems.map(item => (
              <div key={item.id} className="bg-white p-3 rounded-xl border border-amber-200 flex justify-between items-center text-xs">
                <div>
                  <span className="font-bold text-stone-900 block">{item.name}</span>
                  <span className="text-amber-800 font-semibold">Available: {item.available_stock} {item.unit}</span>
                </div>
                <span className="text-[11px] text-stone-500 font-mono">Limit: {item.low_stock_threshold}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Operational Sections Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Quick Management Links */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-stone-800 uppercase tracking-wider">
            Operational Desks
          </h2>

          <Link
            to="/admin/pickup"
            className="block p-4 rounded-2xl bg-white border border-stone-200 hover:border-amber-400 shadow-sm transition space-y-1"
          >
            <div className="flex justify-between items-center">
              <span className="font-bold text-stone-900 text-sm flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-600" />
                Pickup & Verification Desk
              </span>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </div>
            <p className="text-xs text-stone-500">
              Verify beneficiary single-use OTP and execute physical handover.
            </p>
          </Link>

          <Link
            to="/admin/inventory"
            className="block p-4 rounded-2xl bg-white border border-stone-200 hover:border-emerald-400 shadow-sm transition space-y-1"
          >
            <div className="flex justify-between items-center">
              <span className="font-bold text-stone-900 text-sm flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-700" />
                Inventory Stock & Movements
              </span>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </div>
            <p className="text-xs text-stone-500">
              Record new shipments, view physical vs reserved inventory, audit logs.
            </p>
          </Link>

          <Link
            to="/admin/slots"
            className="block p-4 rounded-2xl bg-white border border-stone-200 hover:border-indigo-400 shadow-sm transition space-y-1"
          >
            <div className="flex justify-between items-center">
              <span className="font-bold text-stone-900 text-sm flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-600" />
                Slot & Crowd Control
              </span>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </div>
            <p className="text-xs text-stone-500">
              Configure collection hours, slot capacity, and crowd occupancy limits.
            </p>
          </Link>

          <Link
            to="/admin/bookings"
            className="block p-4 rounded-2xl bg-white border border-stone-200 hover:border-blue-400 shadow-sm transition space-y-1"
          >
            <div className="flex justify-between items-center">
              <span className="font-bold text-stone-900 text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                Item Preparation Queue
              </span>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </div>
            <p className="text-xs text-stone-500">
              Review confirmed reservations and update item preparation progress.
            </p>
          </Link>

          <Link
            to="/admin/beneficiaries"
            className="block p-4 rounded-2xl bg-white border border-stone-200 hover:border-emerald-400 shadow-sm transition space-y-1"
          >
            <div className="flex justify-between items-center">
              <span className="font-bold text-stone-900 text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                Beneficiaries (Masked)
              </span>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </div>
            <p className="text-xs text-stone-500">
              Search beneficiaries with strict PII masking and shop scope.
            </p>
          </Link>

          <Link
            to="/admin/reports"
            className="block p-4 rounded-2xl bg-white border border-stone-200 hover:border-indigo-400 shadow-sm transition space-y-1"
          >
            <div className="flex justify-between items-center">
              <span className="font-bold text-stone-900 text-sm flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                Reports & Reconciliation
              </span>
              <ArrowRight className="w-4 h-4 text-stone-400" />
            </div>
            <p className="text-xs text-stone-500">
              Distribution charts, stock integrity reconciliation, and CSV exports.
            </p>
          </Link>

          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/admin/audit"
              className="p-3 rounded-xl bg-white border border-stone-200 hover:border-stone-400 text-xs font-bold text-stone-800 flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Audit Logs
            </Link>
            <Link
              to="/admin/settings"
              className="p-3 rounded-xl bg-white border border-stone-200 hover:border-stone-400 text-xs font-bold text-stone-800 flex items-center justify-center gap-1.5"
            >
              <Settings className="w-4 h-4 text-stone-600" />
              Settings
            </Link>
          </div>
        </div>

        {/* Recent Bookings Queue */}
        <div className="md:col-span-2 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold text-stone-800 uppercase tracking-wider">
              Recent Appointments
            </h2>
            <Link to="/admin/bookings" className="text-xs font-bold text-emerald-800 hover:underline">
              View All Bookings
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm divide-y divide-stone-100 overflow-hidden">
            {recentBookings.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-400">
                No recent appointments found.
              </div>
            ) : (
              recentBookings.map(b => (
                <div key={b.id} className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:bg-stone-50 transition">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-stone-900 text-sm">{b.booking_reference}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        b.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                        b.status === 'CONFIRMED' ? 'bg-amber-100 text-amber-800' :
                        'bg-stone-100 text-stone-700'
                      }`}>
                        {b.status}
                      </span>
                    </div>
                    <span className="text-xs text-stone-500 block mt-0.5">
                      {b.collection_date} ({b.slot_time}) • Beneficiary #{b.beneficiary_id}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-stone-600">
                      {b.items.map(i => `${i.ration_item_name}: ${i.requested_quantity}${i.unit}`).join(', ')}
                    </span>
                    <button
                      onClick={() => navigate('/admin/pickup', { state: { bookingRef: b.booking_reference } })}
                      className="bg-stone-100 hover:bg-amber-100 text-stone-800 hover:text-amber-900 px-3 py-1.5 rounded-lg text-xs font-bold transition"
                    >
                      Pickup Desk
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
