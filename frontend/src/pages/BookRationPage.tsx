import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { RationItem, Slot } from '../types';
import {
  Package, Calendar, Clock, CheckCircle2, AlertCircle,
  Plus, Minus, ArrowRight, ArrowLeft, ShieldCheck, User
} from 'lucide-react';

export const BookRationPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { user, loginBeneficiary, quickDemoLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [items, setItems] = useState<RationItem[]>([]);
  const [selectedQuantities, setSelectedQuantities] = useState<Record<number, number>>({});
  
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alternativeSlots, setAlternativeSlots] = useState<any[]>([]);

  // Load items on mount
  useEffect(() => {
    api.getRationItems()
      .then(res => {
        setItems(res.filter(i => i.is_active && i.available_stock > 0));
        // Check if preselected item
        const preId = location.state?.preselectedItemId;
        if (preId) {
          setSelectedQuantities({ [preId]: 5 });
        }
      })
      .catch(err => console.error(err));
  }, [location.state]);

  // Load slots when date changes
  useEffect(() => {
    if (selectedDate) {
      api.getSlots(selectedDate)
        .then(res => {
          setSlots(res);
          const firstOpen = res.find(s => s.remaining_capacity > 0);
          if (firstOpen) {
            setSelectedSlotId(firstOpen.id);
          } else {
            setSelectedSlotId(null);
          }
        })
        .catch(err => console.error(err));
    }
  }, [selectedDate]);

  const updateQuantity = (itemId: number, delta: number, maxAvailable: number) => {
    setSelectedQuantities(prev => {
      const current = prev[itemId] || 0;
      const nextVal = Math.max(0, Math.min(maxAvailable, current + delta));
      if (nextVal === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: nextVal };
    });
  };

  const selectedItemsList = Object.entries(selectedQuantities).map(([idStr, qty]) => {
    const item = items.find(i => i.id === Number(idStr));
    return { item, qty };
  }).filter(entry => entry.item !== undefined);

  const selectedSlot = slots.find(s => s.id === selectedSlotId);

  const handleConfirmBooking = async () => {
    if (!user) {
      setError(language === 'ta' ? 'முன்பதிவு செய்ய முதலில் உள்நுழையவும்.' : 'Please sign in first to confirm booking.');
      return;
    }

    if (!selectedSlotId || selectedItemsList.length === 0) {
      setError(language === 'ta' ? 'பொருட்கள் மற்றும் நேரத்தை தேர்வு செய்யவும்.' : 'Please select at least one item and a time slot.');
      return;
    }

    setLoading(true);
    setError(null);
    setAlternativeSlots([]);

    const payload = {
      beneficiary_id: user.id,
      slot_id: selectedSlotId,
      items: selectedItemsList.map(entry => ({
        ration_item_id: entry.item!.id,
        requested_quantity: entry.qty
      }))
    };

    try {
      const res = await api.createBooking(payload);
      navigate('/booking-confirmation', { state: { booking: res } });
    } catch (err: any) {
      try {
        const parsed = JSON.parse(err.message);
        if (parsed.error === 'SLOT_FULL') {
          setError(parsed.message);
          setAlternativeSlots(parsed.alternative_slots || []);
        } else {
          setError(err.message);
        }
      } catch (e) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Page Title & Stepper Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.bookTitle}</h1>
        <p className="text-sm text-stone-500 mt-1">Fair Price Shop #042 - Anna Nagar West, Chennai</p>

        {/* Stepper indicator */}
        <div className="flex items-center justify-between mt-6 max-w-xl mx-auto">
          <div className={`flex items-center gap-2 font-bold text-xs ${step >= 1 ? 'text-emerald-800' : 'text-stone-400'}`}>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center ${step >= 1 ? 'bg-emerald-800 text-white' : 'bg-stone-200 text-stone-600'}`}>1</span>
            <span className="hidden sm:inline">{language === 'ta' ? 'பொருட்கள்' : 'Items'}</span>
          </div>
          <div className={`flex-1 h-1 mx-2 ${step >= 2 ? 'bg-emerald-700' : 'bg-stone-200'}`}></div>
          <div className={`flex items-center gap-2 font-bold text-xs ${step >= 2 ? 'text-emerald-800' : 'text-stone-400'}`}>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center ${step >= 2 ? 'bg-emerald-800 text-white' : 'bg-stone-200 text-stone-600'}`}>2</span>
            <span className="hidden sm:inline">{language === 'ta' ? 'நேரம்' : 'Slot'}</span>
          </div>
          <div className={`flex-1 h-1 mx-2 ${step >= 3 ? 'bg-emerald-700' : 'bg-stone-200'}`}></div>
          <div className={`flex items-center gap-2 font-bold text-xs ${step === 3 ? 'text-emerald-800' : 'text-stone-400'}`}>
            <span className={`w-7 h-7 rounded-full flex items-center justify-center ${step === 3 ? 'bg-emerald-800 text-white' : 'bg-stone-200 text-stone-600'}`}>3</span>
            <span className="hidden sm:inline">{language === 'ta' ? 'உறுதி செய்' : 'Confirm'}</span>
          </div>
        </div>
      </div>

      {/* User Login Warning / Quick Connect if not signed in */}
      {!user && (
        <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <User className="w-5 h-5 text-amber-700 shrink-0" />
            <p className="text-xs sm:text-sm text-amber-900 font-medium">
              {language === 'ta'
                ? 'முன்பதிவு செய்ய பயனாளர் கணக்கில் உள்நுழையவும்.'
                : 'Sign in with your ration card or use 1-click demo to reserve items.'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => quickDemoLogin('beneficiary')}
              className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-sm"
            >
              Quick Demo Citizen
            </button>
            <button
              onClick={() => navigate('/login')}
              className="bg-white border border-stone-300 hover:bg-stone-50 px-3 py-1.5 rounded-xl text-xs font-bold transition"
            >
              {t.login}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 p-4 rounded-2xl text-rose-800 text-sm space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <span className="font-bold">{error}</span>
          </div>

          {/* Alternative Slots suggestion */}
          {alternativeSlots.length > 0 && (
            <div className="mt-3 pt-3 border-t border-rose-200">
              <p className="font-bold text-xs text-rose-900 mb-2">{t.alternativeSlotsTitle}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {alternativeSlots.map((alt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedSlotId(alt.slot_id);
                      setError(null);
                      setAlternativeSlots([]);
                    }}
                    className="text-left bg-white p-2.5 rounded-xl border border-rose-200 hover:border-emerald-600 text-xs font-medium text-stone-800 flex justify-between items-center transition"
                  >
                    <span>{alt.date} ({alt.time})</span>
                    <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
                      {alt.remaining_capacity} {t.capacityRemaining}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 1: Select Items and Quantities */}
      {step === 1 && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-stone-200 shadow-sm space-y-6">
          <h2 className="text-lg font-bold text-stone-900 border-b border-stone-100 pb-3">
            {t.stepItemSelect}
          </h2>

          <div className="space-y-4">
            {items.map(item => {
              const qty = selectedQuantities[item.id] || 0;
              return (
                <div key={item.id} className="p-4 rounded-xl border border-stone-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-emerald-300 transition">
                  <div>
                    <h3 className="font-bold text-stone-900 text-base">{item.name}</h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {t.availableForBooking}: <span className="font-bold text-emerald-800">{item.available_stock} {item.unit}</span>
                    </p>
                  </div>

                  {/* Quantity Stepper */}
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, -1, item.available_stock)}
                      disabled={qty <= 0}
                      className="w-9 h-9 rounded-lg bg-stone-100 hover:bg-stone-200 disabled:opacity-40 flex items-center justify-center font-bold text-stone-700 transition"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-12 text-center font-black text-lg text-emerald-950 font-mono">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, 1, item.available_stock)}
                      disabled={qty >= item.available_stock}
                      className="w-9 h-9 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white disabled:opacity-40 flex items-center justify-center font-bold transition shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-semibold text-stone-500 w-8">{item.unit}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 flex justify-end">
            <button
              onClick={() => {
                if (selectedItemsList.length === 0) {
                  setError(language === 'ta' ? 'குறைந்தது ஒரு பொருளையாவது தேர்வு செய்யவும்.' : 'Please select at least one item.');
                  return;
                }
                setError(null);
                setStep(2);
              }}
              disabled={selectedItemsList.length === 0}
              className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold px-6 py-3 rounded-xl transition text-sm flex items-center gap-2 shadow disabled:opacity-50"
            >
              <span>{t.next}: {t.stepSlotSelect}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Select Date and Slot */}
      {step === 2 && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-stone-200 shadow-sm space-y-6">
          <h2 className="text-lg font-bold text-stone-900 border-b border-stone-100 pb-3">
            {t.stepSlotSelect}
          </h2>

          {/* Date Picker */}
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-2">
              {t.selectDate}
            </label>
            <input
              type="date"
              value={selectedDate}
              min={todayStr}
              onChange={e => setSelectedDate(e.target.value)}
              className="px-4 py-2.5 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none font-bold text-stone-800"
            />
          </div>

          {/* Slots List */}
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-3">
              {t.availableSlots} ({slots.length})
            </label>

            {slots.length === 0 ? (
              <p className="text-stone-500 text-sm py-4">{t.noSlotsAvailable}</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {slots.map(s => {
                  const isSelected = selectedSlotId === s.id;
                  const isFull = s.remaining_capacity <= 0;

                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={isFull}
                      onClick={() => setSelectedSlotId(s.id)}
                      className={`p-4 rounded-xl border text-left transition flex flex-col justify-between ${
                        isFull
                          ? 'bg-stone-50 border-stone-200 opacity-60 cursor-not-allowed'
                          : isSelected
                          ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-600 shadow-sm'
                          : 'bg-white border-stone-200 hover:border-emerald-400'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-bold text-stone-900 text-sm">
                          {s.start_time} - {s.end_time}
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                      </div>

                      <div className="flex items-center justify-between text-xs mt-2">
                        <span className={isFull ? 'text-rose-600 font-bold' : 'text-emerald-700 font-bold'}>
                          {isFull ? t.slotFull : `${s.remaining_capacity} ${t.capacityRemaining}`}
                        </span>
                        <span className="text-stone-400 text-[11px]">Cap: {s.capacity}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 flex justify-between">
            <button
              onClick={() => setStep(1)}
              className="bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold px-5 py-2.5 rounded-xl transition text-sm flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.back}</span>
            </button>

            <button
              onClick={() => {
                if (!selectedSlotId) {
                  setError(language === 'ta' ? 'நேர இடைவெளியை தேர்வு செய்யவும்.' : 'Please select an appointment slot.');
                  return;
                }
                setError(null);
                setStep(3);
              }}
              disabled={!selectedSlotId}
              className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold px-6 py-3 rounded-xl transition text-sm flex items-center gap-2 shadow disabled:opacity-50"
            >
              <span>{t.next}: {t.stepReview}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Review and Confirm Reservation */}
      {step === 3 && (
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-stone-200 shadow-sm space-y-6">
          <h2 className="text-lg font-bold text-stone-900 border-b border-stone-100 pb-3">
            {t.stepReview}
          </h2>

          <div className="bg-stone-50 p-6 rounded-2xl border border-stone-200 space-y-4">
            <h3 className="font-bold text-stone-900 text-base">{t.bookingSummary}</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs text-stone-500 block uppercase font-bold">{t.collectionShop}</span>
                <span className="font-bold text-stone-800">Fair Price Shop #042 (Anna Nagar West)</span>
              </div>

              <div>
                <span className="text-xs text-stone-500 block uppercase font-bold">{t.collectionTime}</span>
                <span className="font-bold text-emerald-900">
                  {selectedDate} at {selectedSlot?.start_time} - {selectedSlot?.end_time}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-stone-200">
              <span className="text-xs text-stone-500 block uppercase font-bold mb-2">
                {language === 'ta' ? 'முன்பதிவு செய்யப்படும் பொருட்கள்' : 'Reserved Ration Items'}
              </span>
              <div className="space-y-1.5">
                {selectedItemsList.map(entry => (
                  <div key={entry.item!.id} className="flex justify-between items-center text-sm bg-white p-2.5 rounded-xl border border-stone-200">
                    <span className="font-bold text-stone-900">{entry.item!.name}</span>
                    <span className="font-black text-emerald-900 font-mono">{entry.qty} {entry.item!.unit}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-between">
            <button
              onClick={() => setStep(2)}
              className="bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold px-5 py-2.5 rounded-xl transition text-sm flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.back}</span>
            </button>

            <button
              onClick={handleConfirmBooking}
              disabled={loading}
              className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold px-8 py-3.5 rounded-xl transition text-base flex items-center gap-2 shadow-lg disabled:opacity-50"
            >
              <ShieldCheck className="w-5 h-5 text-amber-300" />
              <span>{loading ? t.loading : t.confirmReservation}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
