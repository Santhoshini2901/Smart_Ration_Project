import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useSystemStatus } from '../contexts/SystemStatusContext';
import { MapPin, Phone, ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  const { language } = useLanguage();
  const { status } = useSystemStatus();
  const verifiedPhone = status?.integrations.telephony.verified_phone_number || '';

  return (
    <footer className="bg-stone-900 text-stone-300 border-t border-stone-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="text-white text-base font-bold mb-3 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-400" />
              {language === 'ta' ? 'ரேஷன் கடை விவரம் (மாதிரி)' : 'Distribution Center (Demo)'}
            </h3>
            <p className="text-sm text-stone-400 leading-relaxed">
              Fair Price Shop #042 (Demo)<br />
              12, 3rd Avenue, Anna Nagar West, Chennai 600040<br />
              {status?.opening_hours || '09:00 AM - 05:00 PM (Mon-Sat)'}
            </p>
          </div>

          <div>
            <h3 className="text-white text-base font-bold mb-3 flex items-center gap-2">
              <Phone className="w-4 h-4 text-amber-400" />
              {language === 'ta' ? 'தொலைபேசி மற்றும் AI உதவி' : 'Voice Assistance Status'}
            </h3>
            <p className="text-sm text-stone-400 leading-relaxed mb-2">
              {language === 'ta'
                ? 'உள்ளூர் ஆஃப்லைன் பயன்முறையில் குரல் சிமுலேட்டர் மூலம் தமிழ் மற்றும் ஆங்கிலத்தில் சோதிக்கலாம்.'
                : 'Test Tamil and English voice workflows in our local simulator. Public cellular calls require configuring a verified telephony provider.'}
            </p>
            {verifiedPhone ? (
              <div className="inline-block bg-stone-800 text-amber-300 font-mono px-3 py-1 rounded text-sm font-bold border border-stone-700">
                {verifiedPhone}
              </div>
            ) : (
              <Link
                to="/voice"
                className="inline-block bg-stone-800 text-amber-300 px-3 py-1 rounded text-xs font-semibold border border-stone-700 hover:bg-stone-700"
              >
                {language === 'ta'
                  ? 'நேரடி எண் அமைக்கப்படவில்லை • சிமுலேட்டரை திற'
                  : 'Live line not configured • Open Simulator'}
              </Link>
            )}
          </div>

          <div>
            <h3 className="text-white text-base font-bold mb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              {language === 'ta' ? 'பாதுகாப்பு & தனிஉரிமை' : 'Security & Privacy Notice'}
            </h3>
            <p className="text-xs text-stone-400 leading-relaxed">
              {language === 'ta'
                ? 'பொருட்கள் பயனாளரின் சரிபார்ப்புக் குறியீடு (OTP) உறுதி செய்யப்பட்ட பின்னரே வழங்கப்படும். இது மாதிரி திட்டம்; அதிகாரப்பூர்வ அரசு இணையதளம் அல்ல.'
                : 'Ration handover is authorized only upon verified one-time pickup code. This software is NOT connected to official government ration databases without explicit authorization.'}
            </p>
          </div>
        </div>

        <div className="border-t border-stone-800 mt-8 pt-6 flex flex-col sm:flex-row justify-between items-center text-xs text-stone-500 gap-4">
          <p>AI-Powered Smart Ration Management System — Local Demo & Source Distribution</p>
          <div className="flex items-center gap-4">
            <Link to="/help" className="hover:text-emerald-300">
              {language === 'ta' ? 'உதவி & தனியுரிமை' : 'Help & Privacy'}
            </Link>
            <Link to="/admin/login" className="hover:text-amber-300">
              {language === 'ta' ? 'ஊழியர் உள்நுழைவு' : 'Staff Portal'}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
