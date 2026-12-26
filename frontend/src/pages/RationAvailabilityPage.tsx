import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { RationItem } from '../types';
import {
  Package, Search, Filter, AlertTriangle, CheckCircle,
  Calendar, RefreshCw, Info
} from 'lucide-react';

export const RationAvailabilityPage: React.FC = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const [items, setItems] = useState<RationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'in_stock' | 'low_stock'>('all');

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

  const filteredItems = items.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;
    if (filterType === 'in_stock') return item.available_stock > item.low_stock_threshold;
    if (filterType === 'low_stock') return item.available_stock <= item.low_stock_threshold && item.available_stock > 0;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.stockTitle}</h1>
          <p className="text-sm text-stone-500 mt-1">{t.stockSubtitle}</p>
        </div>
        <button
          onClick={fetchItems}
          className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-2 rounded-xl transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{language === 'ta' ? 'புதுப்பி' : 'Refresh'}</span>
        </button>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder={language === 'ta' ? 'பொருளின் பெயரை தேடுக...' : 'Search items...'}
            className="w-full pl-9 pr-3 py-2 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
        </div>

        <div className="flex gap-2 w-full sm:w-auto">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'all' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}
          >
            {language === 'ta' ? 'அனைத்தும்' : 'All Items'}
          </button>
          <button
            onClick={() => setFilterType('in_stock')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'in_stock' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}
          >
            {t.inStock}
          </button>
          <button
            onClick={() => setFilterType('low_stock')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${filterType === 'low_stock' ? 'bg-amber-600 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}
          >
            {t.lowStock}
          </button>
        </div>
      </div>

      {/* Grid of Items */}
      {loading ? (
        <div className="text-center py-12 text-stone-500">{t.loading}</div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200 text-stone-500">
          <Package className="w-12 h-12 mx-auto text-stone-300 mb-3" />
          <p className="font-bold text-stone-700">{language === 'ta' ? 'பொருட்கள் எதுவும் கிடைக்கவில்லை' : 'No items match your search'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map(item => {
            const isLowStock = item.available_stock <= item.low_stock_threshold && item.available_stock > 0;
            const isOutOfStock = item.available_stock <= 0;

            return (
              <div key={item.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex flex-col justify-between hover:border-emerald-300 transition">
                <div className="p-6 space-y-4">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h3 className="font-bold text-lg text-stone-900">{item.name}</h3>
                      <p className="text-xs text-stone-500 mt-0.5">{item.description || 'PDS Essential Commodity'}</p>
                    </div>
                    <span className={`text-xs px-2.5 py-1 rounded-full font-bold flex items-center gap-1 ${
                      isOutOfStock
                        ? 'bg-rose-100 text-rose-800'
                        : isLowStock
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {isOutOfStock ? (
                        t.outOfStock
                      ) : isLowStock ? (
                        <>
                          <AlertTriangle className="w-3 h-3" />
                          {t.lowStock}
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-3 h-3" />
                          {t.inStock}
                        </>
                      )}
                    </span>
                  </div>

                  {/* Stock Level Meters */}
                  <div className="bg-stone-50 p-4 rounded-xl border border-stone-100 space-y-3">
                    <div className="flex justify-between items-baseline">
                      <span className="text-xs font-semibold text-stone-600">{t.availableForBooking}:</span>
                      <span className="text-2xl font-black text-emerald-800">
                        {item.available_stock} <span className="text-sm font-semibold">{item.unit}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-200 text-xs">
                      <div>
                        <span className="text-stone-500 block">{t.totalStock}:</span>
                        <span className="font-bold text-stone-800">{item.total_stock} {item.unit}</span>
                      </div>
                      <div>
                        <span className="text-stone-500 block">{t.reserved}:</span>
                        <span className="font-bold text-amber-700">{item.reserved_stock} {item.unit}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-stone-50/50 border-t border-stone-100">
                  <button
                    onClick={() => navigate('/book', { state: { preselectedItemId: item.id } })}
                    disabled={isOutOfStock}
                    className="w-full bg-emerald-800 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl transition text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>{t.bookThisItem}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
