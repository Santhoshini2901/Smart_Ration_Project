import React, { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { RationItem } from '../types';
import {
  Package, Plus, AlertTriangle, ArrowUpDown, RefreshCw,
  CheckCircle, ShieldAlert
} from 'lucide-react';

export const InventoryManagementPage: React.FC = () => {
  const { t, language } = useLanguage();
  const [items, setItems] = useState<RationItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Stock Adjustment Modal State
  const [adjustingItem, setAdjustingItem] = useState<RationItem | null>(null);
  const [quantityDelta, setQuantityDelta] = useState<number>(50);
  const [adjustmentReason, setAdjustmentReason] = useState<string>('New supply shipment from civil supplies godown');
  const [adjusting, setAdjusting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = () => {
    setLoading(true);
    api.getRationItems()
      .then(res => setItems(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingItem) return;

    setAdjusting(true);
    setError(null);

    try {
      await api.adjustStock(adjustingItem.id, quantityDelta, adjustmentReason);
      setAdjustingItem(null);
      fetchItems();
    } catch (err: any) {
      setError(err.message || 'Failed to adjust stock');
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.inventoryManagement}</h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Fair Price Shop #042 physical, reserved, and available stock levels
          </p>
        </div>

        <button
          onClick={fetchItems}
          className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-2 rounded-xl transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider">
              <tr>
                <th className="p-4">Item Name</th>
                <th className="p-4">Total Stock</th>
                <th className="p-4">Reserved</th>
                <th className="p-4">Available</th>
                <th className="p-4">Alert Limit</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-stone-500">{t.loading}</td>
                </tr>
              ) : items.map(item => {
                const isLow = item.available_stock <= item.low_stock_threshold;
                return (
                  <tr key={item.id} className="hover:bg-stone-50/60 transition">
                    <td className="p-4 font-bold text-stone-900 text-sm">
                      {item.name}
                      <span className="text-[11px] text-stone-400 block font-normal">{item.description}</span>
                    </td>
                    <td className="p-4 font-mono font-bold text-stone-800">{item.total_stock} {item.unit}</td>
                    <td className="p-4 font-mono font-bold text-amber-700">{item.reserved_stock} {item.unit}</td>
                    <td className="p-4 font-mono font-bold text-emerald-800 text-sm">{item.available_stock} {item.unit}</td>
                    <td className="p-4 font-mono text-stone-500">{item.low_stock_threshold} {item.unit}</td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        isLow ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {isLow ? 'Low Stock' : 'Optimal'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => {
                          setAdjustingItem(item);
                          setQuantityDelta(50);
                          setError(null);
                        }}
                        className="bg-stone-100 hover:bg-emerald-50 hover:text-emerald-800 text-stone-700 px-3 py-1.5 rounded-lg font-bold text-xs transition"
                      >
                        Adjust Stock
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjustment Modal */}
      {adjustingItem && (
        <div className="fixed inset-0 bg-stone-950/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-stone-200 space-y-4">
            <h2 className="text-lg font-bold text-stone-900">
              Adjust Stock: {adjustingItem.name}
            </h2>
            <p className="text-xs text-stone-500">
              Current total: {adjustingItem.total_stock} {adjustingItem.unit} (Reserved: {adjustingItem.reserved_stock} {adjustingItem.unit})
            </p>

            {error && (
              <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-xl font-bold">
                {error}
              </div>
            )}

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Quantity Delta (+ to restock, - to write off)
                </label>
                <input
                  type="number"
                  step="any"
                  value={quantityDelta}
                  onChange={e => setQuantityDelta(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Reason for Adjustment (Logged to Audit Trail)
                </label>
                <input
                  type="text"
                  value={adjustmentReason}
                  onChange={e => setAdjustmentReason(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustingItem(null)}
                  className="px-4 py-2 text-stone-600 hover:bg-stone-100 rounded-xl text-xs font-bold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="px-5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow disabled:opacity-50"
                >
                  {adjusting ? t.loading : 'Save Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
