import React, { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { Slot } from '../types';
import { Calendar, Clock, Plus, Users, RefreshCw } from 'lucide-react';

export const SlotManagementPage: React.FC = () => {
  const { t, language } = useLanguage();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);

  // New Slot State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newDate, setNewDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newStartTime, setNewStartTime] = useState('10:00 AM');
  const [newEndTime, setNewEndTime] = useState('11:00 AM');
  const [newCapacity, setNewCapacity] = useState(15);
  const [adding, setAdding] = useState(false);

  const fetchSlots = () => {
    setLoading(true);
    api.getSlots(selectedDate)
      .then(res => setSlots(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSlots();
  }, [selectedDate]);

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await api.createSlot({
        collection_date: newDate,
        start_time: newStartTime,
        end_time: newEndTime,
        capacity: newCapacity
      });
      setShowAddModal(false);
      fetchSlots();
    } catch (err: any) {
      alert(`Failed to add slot: ${err.message}`);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.slotManagement}</h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Fair Price Shop #042 appointment capacity and crowd control
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition shadow"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Slot</span>
          </button>

          <button
            onClick={fetchSlots}
            className="bg-stone-100 hover:bg-stone-200 text-stone-700 p-2.5 rounded-xl transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Date Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex items-center gap-3">
        <label className="text-xs font-bold text-stone-700 uppercase">
          Filter by Date:
        </label>
        <input
          type="date"
          value={selectedDate}
          onChange={e => setSelectedDate(e.target.value)}
          className="px-3 py-1.5 border border-stone-300 rounded-lg text-sm font-bold text-stone-800"
        />
      </div>

      {/* Slots Grid */}
      {loading ? (
        <div className="text-center py-12 text-stone-500">{t.loading}</div>
      ) : slots.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200 text-stone-500">
          <Calendar className="w-12 h-12 text-stone-300 mx-auto mb-2" />
          <p className="font-bold">No slots configured for this date.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {slots.map(s => {
            const isFull = s.remaining_capacity <= 0;
            const occupancyPct = Math.round((s.confirmed_bookings_count / s.capacity) * 100);

            return (
              <div
                key={s.id}
                className={`p-5 rounded-2xl border bg-white shadow-sm transition space-y-3 ${
                  isFull ? 'border-rose-200' : 'border-stone-200 hover:border-emerald-300'
                }`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs text-stone-400 font-mono block">Slot ID #{s.id}</span>
                    <h3 className="font-bold text-stone-900 text-base mt-0.5">{s.start_time} - {s.end_time}</h3>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    isFull ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {isFull ? 'Full' : `${s.remaining_capacity} Open`}
                  </span>
                </div>

                {/* Occupancy Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-stone-600">
                    <span>Occupancy: {s.confirmed_bookings_count} / {s.capacity}</span>
                    <span>{occupancyPct}%</span>
                  </div>
                  <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isFull ? 'bg-rose-500' : 'bg-emerald-600'}`}
                      style={{ width: `${occupancyPct}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Slot Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-stone-200 space-y-4">
            <h2 className="text-lg font-bold text-stone-900">Configure Collection Slot</h2>
            <form onSubmit={handleAddSlot} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">Date</label>
                <input
                  type="date"
                  value={newDate}
                  onChange={e => setNewDate(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">Start Time</label>
                  <input
                    type="text"
                    value={newStartTime}
                    onChange={e => setNewStartTime(e.target.value)}
                    placeholder="10:00 AM"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">End Time</label>
                  <input
                    type="text"
                    value={newEndTime}
                    onChange={e => setNewEndTime(e.target.value)}
                    placeholder="11:00 AM"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">Max Capacity (Beneficiaries)</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={newCapacity}
                  onChange={e => setNewCapacity(parseInt(e.target.value) || 15)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm font-mono font-bold"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-stone-600 hover:bg-stone-100 rounded-xl text-xs font-bold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="px-5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow disabled:opacity-50"
                >
                  {adding ? t.loading : 'Create Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
