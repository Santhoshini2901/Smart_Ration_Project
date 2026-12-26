import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Beneficiary } from '../types';
import { RefreshCw, Search, Shield, Users } from 'lucide-react';

export const BeneficiaryManagementPage: React.FC = () => {
  const [rows, setRows] = useState<Beneficiary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = (q?: string) => {
    setLoading(true);
    setError(null);
    api
      .listBeneficiaries(q)
      .then((res) => setRows(res))
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-700" />
            <span>Beneficiary Directory (Masked)</span>
          </h1>
          <p className="text-xs text-stone-500 mt-1 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-700" />
            <span>Least-privilege view: ration card numbers, phone numbers, and street addresses are masked.</span>
          </p>
        </div>
        <button
          onClick={() => load(search)}
          className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-stone-200 flex gap-2">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load(search)}
            placeholder="Search by beneficiary name..."
            className="w-full pl-9 pr-3 py-2 border border-stone-300 rounded-xl text-sm"
          />
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
        </div>
        <button
          onClick={() => load(search)}
          className="bg-emerald-800 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold"
        >
          Search
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase">
            <tr>
              <th className="p-4">ID</th>
              <th className="p-4">Name</th>
              <th className="p-4">Ration Card (Masked)</th>
              <th className="p-4">Phone (Masked)</th>
              <th className="p-4">Area</th>
              <th className="p-4">Language</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-stone-500">Loading...</td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-stone-400">No beneficiaries found.</td>
              </tr>
            ) : (
              rows.map((b) => (
                <tr key={b.id} className="hover:bg-stone-50">
                  <td className="p-4 font-mono text-stone-500">#{b.id}</td>
                  <td className="p-4 font-bold text-stone-900">{b.name}</td>
                  <td className="p-4 font-mono text-stone-700">{b.ration_card_number}</td>
                  <td className="p-4 font-mono text-stone-700">{b.phone_number}</td>
                  <td className="p-4 text-stone-600">{b.address || '—'}</td>
                  <td className="p-4 uppercase font-bold text-stone-600">{b.language_preference}</td>
                  <td className="p-4">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        b.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {b.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
