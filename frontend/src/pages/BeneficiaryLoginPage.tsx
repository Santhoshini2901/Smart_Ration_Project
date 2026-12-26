import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { CreditCard, Phone, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';

export const BeneficiaryLoginPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { loginBeneficiary, quickDemoLogin } = useAuth();
  const navigate = useNavigate();

  const [card, setCard] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!card.trim() || !phone.trim()) {
      setError(language === 'ta' ? 'ரேஷன் அட்டை எண் மற்றும் தொலைபேசி எண்ணை உள்ளிடவும்.' : 'Please enter both ration card number and phone number.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await api.loginBeneficiary(card.trim(), phone.trim());
      loginBeneficiary(res.beneficiary, res.token);
      navigate('/book');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSelect = (demoCard: string, demoPhone: string) => {
    setCard(demoCard);
    setPhone(demoPhone);
    setError(null);
  };

  return (
    <div className="max-w-md mx-auto my-12 px-4">
      <div className="bg-white p-8 rounded-2xl border border-stone-200 shadow-md">
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center mx-auto mb-3">
            <CreditCard className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900">{t.login}</h1>
          <p className="text-xs text-stone-500 mt-1">
            {language === 'ta' ? 'உங்கள் ஸ்மார்ட் ரேஷன் அட்டை மூலம் உள்நுழைக' : 'Enter your registered smart ration card details'}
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
              {language === 'ta' ? 'ரேஷன் அட்டை எண்' : 'Ration Card Number'}
            </label>
            <div className="relative">
              <input
                type="text"
                value={card}
                onChange={e => setCard(e.target.value)}
                placeholder="e.g. TN04-2024-8931"
                className="w-full px-3 py-2.5 pl-10 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none uppercase font-mono"
              />
              <CreditCard className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
              {language === 'ta' ? 'பதிவு செய்த தொலைபேசி எண்' : 'Registered Phone Number'}
            </label>
            <div className="relative">
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full px-3 py-2.5 pl-10 border border-stone-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none font-mono"
              />
              <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-800 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl transition text-sm shadow disabled:opacity-50"
          >
            {loading ? t.loading : (language === 'ta' ? 'உள்நுழைக' : 'Sign In')}
          </button>
        </form>

        {/* 1-Click Demo Accounts for Easy Offline Testing */}
        <div className="mt-6 pt-6 border-t border-stone-100">
          <p className="text-xs font-bold text-stone-600 mb-2.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>{language === 'ta' ? 'மாதிரி பயனாளர் (Offline Demo):' : 'Quick Demo Beneficiaries:'}</span>
          </p>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleDemoSelect("TN04-2024-8931", "9876543210")}
              className="w-full text-left p-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 transition flex justify-between items-center text-xs"
            >
              <div>
                <span className="font-bold text-stone-900 block">Murugan K (தமிழ்)</span>
                <span className="text-stone-500 font-mono text-[11px]">TN04-2024-8931 • 9876543210</span>
              </div>
              <span className="text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2 py-0.5 rounded">Fill Demo</span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoSelect("TN04-2024-4412", "9876543211")}
              className="w-full text-left p-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 transition flex justify-between items-center text-xs"
            >
              <div>
                <span className="font-bold text-stone-900 block">Kavitha R (English)</span>
                <span className="text-stone-500 font-mono text-[11px]">TN04-2024-4412 • 9876543211</span>
              </div>
              <span className="text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2 py-0.5 rounded">Fill Demo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
