import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import {
  ItemDistributionItem,
  ReconciliationItem,
  SlotOccupancyItem,
} from '../types';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  RefreshCw,
} from 'lucide-react';

export const ReportsAnalyticsPage: React.FC = () => {
  const [recon, setRecon] = useState<ReconciliationItem[]>([]);
  const [occupancy, setOccupancy] = useState<SlotOccupancyItem[]>([]);
  const [distribution, setDistribution] = useState<ItemDistributionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const loadReports = () => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.getReconciliation(),
      api.getSlotOccupancy(),
      api.getItemDistribution(),
    ])
      .then(([r, o, d]) => {
        setRecon(r);
        setOccupancy(o);
        setDistribution(d);
      })
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleExport = async () => {
    try {
      setExporting(true);
      await api.downloadDistributionCsv();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  const maxDelivered = Math.max(1, ...distribution.map((d) => d.total_delivered));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-emerald-700" />
            <span>Reports, Analytics & Stock Reconciliation</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            All figures are calculated directly from live backend transactions.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleExport}
            disabled={exporting}
            className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Exporting...' : 'Export CSV Report'}
          </button>
          <button
            onClick={loadReports}
            className="bg-stone-100 hover:bg-stone-200 text-stone-700 p-2 rounded-xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
          {error}
        </div>
      )}

      {/* Item-wise Distribution */}
      <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm space-y-4">
        <h2 className="font-bold text-stone-900">Item-Wise Completed Distribution</h2>
        {distribution.length === 0 ? (
          <p className="text-xs text-stone-400">No items found.</p>
        ) : (
          <div className="space-y-3">
            {distribution.map((d) => {
              const widthPct = Math.round((d.total_delivered / maxDelivered) * 100);
              return (
                <div key={d.item_id} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-stone-800">{d.name}</span>
                    <span className="font-mono text-emerald-800">
                      {d.total_delivered} {d.unit} delivered ({d.completed_bookings} pickups)
                    </span>
                  </div>
                  <div className="w-full h-3 bg-stone-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-700 rounded-full" style={{ width: `${widthPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inventory Reconciliation */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-stone-100">
          <h2 className="font-bold text-stone-900">Inventory Reconciliation Check</h2>
          <p className="text-xs text-stone-500">
            Compares stored reserved/available stock against active uncollected bookings.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-stone-600 uppercase font-bold">
              <tr>
                <th className="p-4">Item</th>
                <th className="p-4">Physical</th>
                <th className="p-4">Stored Reserved</th>
                <th className="p-4">Active Bookings Reserved</th>
                <th className="p-4">Stored Available</th>
                <th className="p-4">Integrity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 font-mono">
              {recon.map((r) => (
                <tr key={r.item_id}>
                  <td className="p-4 font-sans font-bold text-stone-900">{r.name}</td>
                  <td className="p-4">{r.total_stock} {r.unit}</td>
                  <td className="p-4">{r.stored_reserved} {r.unit}</td>
                  <td className="p-4">{r.calculated_reserved} {r.unit}</td>
                  <td className="p-4">{r.stored_available} {r.unit}</td>
                  <td className="p-4 font-sans">
                    {r.has_discrepancy ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5" /> Review
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Balanced
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slot Occupancy */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-stone-100">
          <h2 className="font-bold text-stone-900">Slot Occupancy Summary</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-stone-600 uppercase font-bold">
              <tr>
                <th className="p-4">Date</th>
                <th className="p-4">Time Window</th>
                <th className="p-4">Booked / Capacity</th>
                <th className="p-4">Occupancy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {occupancy.slice(0, 15).map((s) => (
                <tr key={s.slot_id}>
                  <td className="p-4 font-mono">{s.collection_date}</td>
                  <td className="p-4">{s.time_window}</td>
                  <td className="p-4 font-mono">{s.booked} / {s.capacity}</td>
                  <td className="p-4 w-48">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${s.occupancy_percent >= 100 ? 'bg-rose-500' : 'bg-emerald-600'}`}
                          style={{ width: `${Math.min(100, s.occupancy_percent)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] w-10 text-right">{s.occupancy_percent}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
