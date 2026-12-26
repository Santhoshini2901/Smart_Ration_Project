import React, { useEffect, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { AuditLog } from '../types';
import { Download, RefreshCw } from 'lucide-react';

export const AuditLogsPage: React.FC = () => {
  const { t } = useLanguage();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = () => {
    setLoading(true);
    setError(null);
    api
      .getAuditLogs()
      .then((res) => setLogs(res))
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const handleExportCsv = async () => {
    try {
      await api.downloadDistributionCsv();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.auditLogs}</h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Operational and security audit records (restricted to admin/auditor)
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition shadow"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportCsv}</span>
          </button>

          <button
            onClick={fetchLogs}
            className="bg-stone-100 hover:bg-stone-200 text-stone-700 p-2.5 rounded-xl transition"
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

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider">
              <tr>
                <th className="p-4">Timestamp</th>
                <th className="p-4">Actor</th>
                <th className="p-4">Action</th>
                <th className="p-4">Target</th>
                <th className="p-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 font-mono text-[11px]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-stone-500 font-sans">{t.loading}</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-stone-400 font-sans">No audit records found.</td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-stone-50 transition">
                    <td className="p-4 text-stone-500">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="p-4 font-bold text-stone-800">
                      <span className="bg-stone-100 px-2 py-0.5 rounded text-[10px]">
                        {l.actor_type}:{l.actor_id || 'system'}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className="font-bold text-emerald-800">{l.action}</span>
                    </td>
                    <td className="p-4 text-stone-600">
                      {l.target_type ? `${l.target_type} #${l.target_id || ''}` : '--'}
                    </td>
                    <td className="p-4 text-stone-700 font-sans max-w-md">{l.details || '--'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
