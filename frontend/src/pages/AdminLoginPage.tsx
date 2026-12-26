import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Shield, Lock, User, AlertCircle, Sparkles } from 'lucide-react';

export const AdminLoginPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { loginAdmin, quickDemoLogin } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Please enter username and password.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await api.loginAdmin(username.trim(), password.trim());
      loginAdmin(res.user, res.access_token);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleFillDemo = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError(null);
  };

  return (
    <div className="max-w-md mx-auto my-12 px-4">
      <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-lg">
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center mx-auto mb-3">
            <Shield className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900">{t.staffLogin}</h1>
          <p className="text-xs text-stone-500 mt-1">
            Fair Price Shop Staff & Administration Access
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
              Username
            </label>
            <div className="relative">
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="e.g. staff1 or admin"
                className="w-full px-3 py-2.5 pl-10 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
              <User className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
              Password
            </label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 pl-10 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
              <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-3 rounded-xl transition text-sm shadow disabled:opacity-50"
          >
            {loading ? t.loading : 'Sign In as Staff / Admin'}
          </button>
        </form>

        {/* 1-Click Offline Demo Credentials */}
        <div className="mt-6 pt-6 border-t border-stone-100">
          <p className="text-xs font-bold text-stone-600 mb-2.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Pre-seeded Demo Accounts (Offline Testing):</span>
          </p>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleFillDemo("staff1", "Staff@123")}
              className="w-full text-left p-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 transition flex justify-between items-center text-xs"
            >
              <div>
                <span className="font-bold text-stone-900 block">Shop Staff (Pickup Desk)</span>
                <span className="text-stone-500 font-mono text-[11px]">User: staff1 • Pass: Staff@123</span>
              </div>
              <span className="text-amber-800 font-bold text-[11px] bg-amber-50 px-2 py-0.5 rounded">Fill Demo</span>
            </button>

            <button
              type="button"
              onClick={() => handleFillDemo("admin", "Admin@123")}
              className="w-full text-left p-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 transition flex justify-between items-center text-xs"
            >
              <div>
                <span className="font-bold text-stone-900 block">System Administrator</span>
                <span className="text-stone-500 font-mono text-[11px]">User: admin • Pass: Admin@123</span>
              </div>
              <span className="text-amber-800 font-bold text-[11px] bg-amber-50 px-2 py-0.5 rounded">Fill Demo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
