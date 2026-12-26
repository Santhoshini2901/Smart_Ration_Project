import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useSystemStatus } from '../contexts/SystemStatusContext';
import { HelpCircle, ShieldCheck, WifiOff } from 'lucide-react';

export const HelpContactPage: React.FC = () => {
  const { t, language } = useLanguage();
  const { status } = useSystemStatus();
  const verifiedPhone = status?.integrations.telephony.verified_phone_number || '';

  const faqs =
    language === 'ta'
      ? [
          {
            q: 'ஸ்மார்ட் ரேஷன் முன்பதிவு என்றால் என்ன?',
            a: 'ரேஷன் கடையில் நீண்ட நேரம் வரிசையில் நிற்பதை தவிர்க்கவும், பொருட்கள் இருப்பதை உறுதி செய்யவும் பயனாளர்கள் தங்களுக்கு வசதியான நாள் மற்றும் நேரத்தை முன்கூட்டியே பதிவு செய்து கொள்ளும் வசதியாகும்.',
          },
          {
            q: 'இணையம் அல்லது ஸ்மார்ட்போன் இல்லையென்றால் எப்படி முன்பதிவு செய்வது?',
            a: verifiedPhone
              ? `எங்கள் தொலைபேசி உதவி எண்ணை (${verifiedPhone}) அழைத்து தமிழ் அல்லது ஆங்கிலத்தில் பேசலாம்.`
              : 'தற்போது நேரடி தொலைபேசி எண் கட்டமைக்கப்படவில்லை. உள்ளூர் குரல் சிமுலேட்டர் மூலம் சோதனை செய்யலாம்.',
          },
          {
            q: 'கடைக்குச் செல்லும்போது என்ன கொண்டு செல்ல வேண்டும்?',
            a: 'உங்கள் குடும்ப ரேஷன் அட்டை மற்றும் முன்பதிவு செய்தபோது கிடைத்த 6-இலக்க ஒருமுறை சரிபார்ப்புக் குறியீடு (OTP) ஆகியவற்றை கொண்டு செல்ல வேண்டும்.',
          },
          {
            q: 'குறிப்பிட்ட நேரத்தில் கடைக்கு செல்ல முடியாவிட்டால் என்ன செய்வது?',
            a: 'உங்கள் முன்பதிவை இணையதளம் மூலம் ரத்து செய்யலாம் அல்லது வேறு நேரத்திற்கு மாற்றிக் கொள்ளலாம். ஒதுக்கப்பட்ட பொருட்கள் வேறு எவருக்கும் தவறாக வழங்கப்படாது.',
          },
        ]
      : [
          {
            q: 'What is the Smart Ration Booking System?',
            a: 'A public distribution appointment portal allowing cardholders to check current stock, reserve items, and pick a collection slot to reduce waiting times and crowding.',
          },
          {
            q: 'How does phone-call access work?',
            a: verifiedPhone
              ? `Call our configured helpline at ${verifiedPhone} to check stock and request appointments in Tamil or English.`
              : 'Live cellular phone-call integration is NOT configured yet on this local demo. You can test the exact same Tamil/English conversational workflow in the local Voice Simulator.',
          },
          {
            q: 'What should I bring to the ration shop?',
            a: 'Bring your ration card and the single-use 6-digit pickup verification code issued for your booking. A booking reference alone cannot authorize ration handover.',
          },
          {
            q: 'What happens if I cannot arrive on time?',
            a: 'Your reserved items stay linked to your booking according to shop policy. You may reschedule or cancel from My Bookings to release the stock for others.',
          },
        ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">{t.help}</h1>
        <p className="text-sm text-stone-500 mt-1">
          {language === 'ta'
            ? 'அடிக்கடி கேட்கப்படும் கேள்விகள் மற்றும் தொடர்பு விவரங்கள்'
            : 'Frequently Asked Questions, Offline Mode & Privacy Notice'}
        </p>
      </div>

      {/* Helpline / Simulator Status Card */}
      <div className="bg-emerald-900 text-white p-6 sm:p-8 rounded-3xl shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="text-xs uppercase font-mono tracking-wider text-amber-300 font-bold block mb-1">
            {verifiedPhone ? 'Configured Citizen Helpline' : 'Voice Integration Status'}
          </span>
          {verifiedPhone ? (
            <div className="text-2xl sm:text-3xl font-black font-mono">{verifiedPhone}</div>
          ) : (
            <div className="text-lg sm:text-xl font-bold text-amber-200">
              {language === 'ta'
                ? 'நேரடி எண் அமைக்கப்படவில்லை (உள்ளூர் சிமுலேட்டர்)'
                : 'Live phone number not configured yet'}
            </div>
          )}
          <p className="text-xs text-emerald-200 mt-1">
            {verifiedPhone
              ? 'Available in Tamil & English.'
              : 'Requires a Twilio/Exotel provider account, verified phone number, and public HTTPS webhook.'}
          </p>
          <Link
            to="/voice"
            className="inline-block mt-3 bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold text-xs px-4 py-2 rounded-xl"
          >
            {language === 'ta' ? 'குரல் சிமுலேட்டரை திற' : 'Open Local Voice Simulator'}
          </Link>
        </div>

        <div className="bg-emerald-950 p-4 rounded-2xl border border-emerald-800 text-xs space-y-1">
          <span className="font-bold text-emerald-300 block">Distribution Center (Demo):</span>
          <span className="text-stone-300 block">Fair Price Shop #042</span>
          <span className="text-stone-400 block">12, 3rd Ave, Anna Nagar West, Chennai</span>
        </div>
      </div>

      {/* Offline Limitations */}
      <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl space-y-2 text-xs text-amber-950">
        <h3 className="font-bold flex items-center gap-1.5 text-sm">
          <WifiOff className="w-4 h-4 text-amber-700" />
          <span>What Works Offline vs What Requires External Setup</span>
        </h3>
        <ul className="list-disc list-inside space-y-1 text-stone-700">
          <li><strong>Works offline locally:</strong> Website, backend API, SQLite database, bookings, stock reservation, OTP pickup verification, in-app notifications, audit logs, CSV export, and Tamil/English voice simulator.</li>
          <li><strong>Requires internet + credentials:</strong> Real public phone calls (Twilio/Exotel + public HTTPS webhook), real SMS delivery, cloud AI/LLM speech services, and any authorized government database API.</li>
        </ul>
      </div>

      {/* FAQs */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-emerald-700" />
          <span>{language === 'ta' ? 'பொதுவான கேள்விகள் & பதில்கள்' : 'Frequently Asked Questions'}</span>
        </h2>

        <div className="space-y-3">
          {faqs.map((faq, idx) => (
            <div key={idx} className="bg-white p-5 rounded-2xl border border-stone-200 shadow-sm space-y-2">
              <h3 className="font-bold text-stone-900 text-sm">{faq.q}</h3>
              <p className="text-xs text-stone-600 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="bg-stone-50 border border-stone-200 p-6 rounded-2xl space-y-2 text-xs text-stone-600">
        <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>Privacy & Data Protection Notice</span>
        </h3>
        <p className="leading-relaxed">
          Personal identifiers such as ration card numbers, phone numbers, and street addresses are masked on list views. Only hashed session tokens and hashed single-use pickup codes are stored in the database. This demo uses synthetic records only and is not affiliated with any government agency.
        </p>
      </div>
    </div>
  );
};
