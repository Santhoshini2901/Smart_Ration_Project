import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { Booking } from '../types';
import {
  Clock, CheckCircle, Search, Filter, RefreshCw,
  KeyRound, Package, ArrowRight, User
} from 'lucide-react';

export const BookingManagementPage: React.FC = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchBookings = () => {
    setLoading(true);
    api.listAllBookings(filterStatus === 'ALL' ? undefined : filterStatus)
      .then(res => setBookings(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchBookings();
  }, [filterStatus]);

  const handleUpdatePreparation = async (bookingId: number, newStatus: string) => {
    try {
      await api.updatePreparationStatus(bookingId, newStatus);
      fetchBookings();
    } catch (err: any) {
      alert(`Failed to update preparation status: ${err.message}`);
    }
  };

  const filteredBookings = bookings.filter(b => {
    const s = searchTerm.toLowerCase();
    return b.booking_reference.toLowerCase().includes(s) ||
      (b.beneficiary_name && b.beneficiary_name.toLowerCase().includes(s));
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.preparationQueue}</h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Manage preparation progress and review all shop bookings
          </p>
        </div>

        <button
          onClick={fetchBookings}
          className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-2 rounded-xl transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search booking ref or beneficiary..."
            className="w-full pl-9 pr-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
        </div>

        <div className="flex flex-wrap gap-1.5 w-full md:w-auto text-xs font-bold">
          {['ALL', 'CONFIRMED', 'PREPARED', 'COMPLETED', 'CANCELLED'].map(st => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg transition ${
                filterStatus === st
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Bookings Queue List */}
      {loading ? (
        <div className="text-center py-12 text-stone-500">{t.loading}</div>
      ) : filteredBookings.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200 text-stone-500">
          <Clock className="w-12 h-12 text-stone-300 mx-auto mb-2" />
          <p className="font-bold">No bookings found for the selected filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBookings.map(b => (
            <div
              key={b.id}
              className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm hover:border-emerald-300 transition flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4"
            >
              {/* Booking Info */}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-stone-900 text-base">{b.booking_reference}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    b.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                    b.status === 'CONFIRMED' ? 'bg-amber-100 text-amber-800' :
                    b.status === 'PREPARED' ? 'bg-blue-100 text-blue-800' :
                    'bg-stone-100 text-stone-600'
                  }`}>
                    {b.status}
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    b.preparation_status === 'READY' ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-600'
                  }`}>
                    Prep: {b.preparation_status}
                  </span>
                </div>

                <div className="text-xs text-stone-500 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Slot: <strong className="text-stone-800">{b.collection_date} ({b.slot_time})</strong></span>
                  <span>Beneficiary: <strong className="text-stone-800">{b.beneficiary_name || `#${b.beneficiary_id}`}</strong></span>
                </div>

                <div className="text-xs font-mono text-emerald-900 pt-1">
                  Items: {b.items.map(i => `${i.ration_item_name}: ${i.requested_quantity} ${i.unit}`).join(' • ')}
                </div>
              </div>

              {/* Staff Queue Controls */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {b.status !== 'COMPLETED' && b.status !== 'CANCELLED' && (
                  <>
                    <button
                      onClick={() => handleUpdatePreparation(b.id, 'IN_PROGRESS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                        b.preparation_status === 'IN_PROGRESS'
                          ? 'bg-amber-100 border-amber-300 text-amber-900'
                          : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      In Progress
                    </button>
                    <button
                      onClick={() => handleUpdatePreparation(b.id, 'READY')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                        b.preparation_status === 'READY'
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      Mark Ready
                    </button>
                  </>
                )}

                <button
                  onClick={() => navigate('/admin/pickup', { state: { bookingRef: b.booking_reference } })}
                  className="bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 transition shadow-sm"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Verify / Pickup</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
