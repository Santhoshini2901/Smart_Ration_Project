import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useSystemStatus } from '../contexts/SystemStatusContext';
import { api } from '../services/api';
import { RationItem } from '../types';
import {
  Package, Calendar, PhoneCall, CheckCircle, Clock,
  ShieldCheck, ArrowRight, Sparkles, AlertCircle
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { status } = useSystemStatus();
  const verifiedPhone = status?.integrations.telephony.verified_phone_number || '';
  const [items, setItems] = useState<RationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getRationItems()
      .then(res => setItems(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Banner */}
      <section className="bg-gradient-to-b from-emerald-900 to-emerald-800 text-white py-16 px-4 sm:px-6 lg:px-8 shadow-md">
        <div className="max-w-5xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 bg-emerald-700/80 border border-emerald-500/30 px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-emerald-100 shadow-sm">
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>{language === 'ta' ? 'தமிழ்நாடு பொது விநியோகத் திட்டம் - ஸ்மார்ட் முன்பதிவு' : 'Tamil Nadu Smart Ration & Appointment System'}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-4xl mx-auto">
            {t.heroTitle}
          </h1>

          <p className="text-base sm:text-xl text-emerald-100 max-w-3xl mx-auto leading-relaxed">
            {t.heroDesc}
          </p>

          {/* Primary Action Buttons */}
          <div className="pt-4 flex flex-wrap justify-center gap-4">
            <Link
              to="/stock"
              className="bg-white text-emerald-950 hover:bg-emerald-50 px-6 py-3.5 rounded-xl font-bold text-base shadow-lg transition flex items-center gap-2 transform active:scale-95"
            >
              <Package className="w-5 h-5 text-emerald-700" />
              {t.heroActionStock}
            </Link>

            <Link
              to="/book"
              className="bg-amber-400 text-stone-950 hover:bg-amber-300 px-6 py-3.5 rounded-xl font-bold text-base shadow-lg transition flex items-center gap-2 transform active:scale-95"
            >
              <Calendar className="w-5 h-5 text-stone-900" />
              {t.heroActionBook}
            </Link>

            <Link
              to="/voice"
              className="bg-emerald-700/90 hover:bg-emerald-600 text-white px-5 py-3.5 rounded-xl font-bold text-base border border-emerald-500/50 shadow transition flex items-center gap-2"
            >
              <PhoneCall className="w-5 h-5 text-amber-300" />
              {t.heroActionVoice}
            </Link>
          </div>
        </div>
      </section>

      {/* 3 Simple Steps */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
            {language === 'ta' ? 'எளிய 3 படிகளில் ரேஷன் வாங்குங்கள்' : 'How It Works for Every Family'}
          </h2>
          <p className="text-stone-600 mt-2 text-sm sm:text-base">
            {language === 'ta' ? 'நேரத்தையும் உழைப்பையும் மிச்சப்படுத்தும் நவீன முறை' : 'Simple, transparent, and fair distribution without crowding'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm hover:shadow-md transition">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xl mb-4">
              <Package className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-stone-900 mb-2">{t.step1Title}</h3>
            <p className="text-stone-600 text-sm leading-relaxed">{t.step1Desc}</p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm hover:shadow-md transition">
            <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-xl mb-4">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-stone-900 mb-2">{t.step2Title}</h3>
            <p className="text-stone-600 text-sm leading-relaxed">{t.step2Desc}</p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm hover:shadow-md transition">
            <div className="w-12 h-12 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold text-xl mb-4">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-stone-900 mb-2">{t.step3Title}</h3>
            <p className="text-stone-600 text-sm leading-relaxed">{t.step3Desc}</p>
          </div>
        </div>
      </section>

      {/* Live Available Stock Highlights */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-stone-100/80 rounded-2xl p-6 sm:p-8 border border-stone-200">
          <div className="flex flex-wrap justify-between items-center mb-6 gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-stone-900">
                {language === 'ta' ? 'இன்றைய நேரடி ரேஷன் இருப்பு' : 'Live Ration Stock at Fair Price Shop #042'}
              </h2>
              <p className="text-xs sm:text-sm text-stone-600">
                {language === 'ta' ? 'அண்ணா நகர் மேற்கு நியாய விலைக் கடை' : 'Anna Nagar West Distribution Center'}
              </p>
            </div>
            <Link
              to="/stock"
              className="text-emerald-800 hover:text-emerald-900 font-bold text-sm flex items-center gap-1 group"
            >
              <span>{language === 'ta' ? 'அனைத்து விவரங்களையும் காண்க' : 'View Full Inventory'}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
            </Link>
          </div>

          {loading ? (
            <div className="text-center py-8 text-stone-500">{t.loading}</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {items.map(item => (
                <div key={item.id} className="bg-white p-4 rounded-xl border border-stone-200 shadow-sm">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-bold text-stone-900 text-base">{item.name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${item.available_stock > item.low_stock_threshold ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {item.available_stock > item.low_stock_threshold ? t.inStock : t.lowStock}
                    </span>
                  </div>
                  <div className="text-2xl font-black text-emerald-900 my-1">
                    {item.available_stock} <span className="text-sm font-semibold text-stone-600">{item.unit}</span>
                  </div>
                  <div className="text-xs text-stone-500">
                    {t.availableForBooking} ({item.total_stock} {item.unit} total)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Voice Call Feature Spotlight */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-amber-500/10 border-2 border-amber-300 rounded-3xl p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 bg-amber-200/60 text-amber-900 px-3 py-1 rounded-full text-xs font-bold">
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{language === 'ta' ? 'எளிய தொலைபேசி வழி சேவை' : 'Dial From Any Ordinary Phone'}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900">
              {language === 'ta' ? 'இணையம் தேவையில்லை! தொலைபேசியில் அழைக்கவும்' : 'No Smartphone or Internet Needed to Book'}
            </h2>
            <p className="text-stone-700 text-sm sm:text-base leading-relaxed">
              {language === 'ta'
                ? 'வயதானவர்கள் மற்றும் ஸ்மார்ட்போன் பயன்படுத்த முடியாத பயனாளர்கள் எங்களின் பிரத்யேக உதவி எண்ணை அழைத்து, தமிழில் பேசி அல்லது விசைப்பலகை மூலம் தங்களின் ரேஷன் பொருட்களை எளிதாக முன்பதிவு செய்யலாம்.'
                : 'Beneficiaries who prefer telephone calls can simply dial our toll-free service number. Our AI assistant will speak in Tamil or English, check stock, and confirm appointments.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              {verifiedPhone ? (
                <div className="bg-stone-900 text-amber-300 px-4 py-2.5 rounded-xl font-mono font-bold text-lg shadow-sm">
                  {verifiedPhone}
                </div>
              ) : (
                <div className="bg-stone-900 text-amber-300 px-4 py-2.5 rounded-xl font-semibold text-xs shadow-sm">
                  {language === 'ta'
                    ? 'நேரடி தொலைபேசி எண் இன்னும் அமைக்கப்படவில்லை (உள்ளூர் சிமுலேட்டர்)'
                    : 'Live phone number not configured yet (Local simulator mode)'}
                </div>
              )}
              <Link
                to="/voice"
                className="bg-emerald-800 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow transition"
              >
                {language === 'ta' ? 'குரல் உதவியாளரை சோதிக்க' : 'Launch Voice Simulator'}
              </Link>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-amber-200 shadow-md max-w-sm w-full space-y-3">
            <h4 className="font-bold text-stone-900 text-sm flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              {language === 'ta' ? 'தொலைபேசி சேவையின் நன்மைகள்:' : 'Key Phone Assistance Features:'}
            </h4>
            <ul className="text-xs text-stone-600 space-y-2">
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">•</span>
                <span>{language === 'ta' ? 'தமிழ் மற்றும் ஆங்கில குரல் வழிகாட்டல்' : 'Tamil & English spoken prompts'}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">•</span>
                <span>{language === 'ta' ? 'நேரடி இருப்பு மற்றும் காலியிட விவரம்' : 'Real-time stock and appointment availability'}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">•</span>
                <span>{language === 'ta' ? 'ஒரே மைய தரவுத்தளத்தில் நேரடி முன்பதிவு' : 'Shares exact same backend database as portal'}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">•</span>
                <span>{language === 'ta' ? 'முன்பதிவு எண் குரல் மூலம் தெரிவிக்கப்படும்' : 'Spoken booking confirmation & reference number'}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
