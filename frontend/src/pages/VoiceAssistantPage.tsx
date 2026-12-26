import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { VoiceConfig, VoiceMessage } from '../types';
import {
  CheckCircle2,
  Globe,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Volume2,
} from 'lucide-react';

export const VoiceAssistantPage: React.FC = () => {
  const { t, language, setLanguage } = useLanguage();

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [messages, setMessages] = useState<VoiceMessage[]>([]);
  const [inputTranscript, setInputTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [showVerify, setShowVerify] = useState(false);
  const [verifyCard, setVerifyCard] = useState('');
  const [verifyPhone, setVerifyPhone] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [voiceConfig, setVoiceConfig] = useState<VoiceConfig | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    api.getVoiceConfig().then(setVoiceConfig).catch(() => {});
    initSession(language);
  }, []);

  const initSession = async (lang: 'ta' | 'en') => {
    try {
      setLanguage(lang);
      const res = await api.initVoiceSession(lang);
      setSessionToken(res.session_token);
      setIsVerified(false);
      setShowVerify(false);
      setMessages([
        {
          sender: 'assistant',
          text: res.welcome_message,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      speakText(res.welcome_message, lang);
    } catch (err) {
      console.error('Failed to init voice session:', err);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const speakText = (text: string, lang: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
      utterance.rate = 0.95;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const toggleSpeechRecognition = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert(
        language === 'ta'
          ? 'உங்கள் உலாவியில் குரல் அறிதல் ஆதரிக்கப்படவில்லை. தயவுசெய்து தட்டச்சு செய்யவும்.'
          : 'Browser speech recognition is not supported in this browser. Please type your message.'
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInputTranscript(transcript);
      handleSendMessage(transcript);
    };
    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleVerifyCaller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || !verifyCard.trim() || !verifyPhone.trim()) return;
    setVerifying(true);
    try {
      const res = await api.verifyVoiceSession(
        sessionToken,
        verifyCard.trim(),
        verifyPhone.trim()
      );
      setIsVerified(res.verified);
      setShowVerify(!res.verified);
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text: res.message,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          intent: res.verified ? 'IDENTITY_VERIFIED' : 'VERIFY_FAILED',
        },
      ]);
      speakText(res.message, res.language);
    } finally {
      setVerifying(false);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputTranscript).trim();
    if (!text || !sessionToken || loading) return;

    setMessages((prev) => [
      ...prev,
      {
        sender: 'user',
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setInputTranscript('');
    setLoading(true);

    try {
      const res = await api.processVoiceUtterance(sessionToken, text, language);
      setIsVerified(res.is_verified);
      if (res.state === 'AWAITING_VERIFICATION') {
        setShowVerify(true);
      }
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text: res.assistant_speech,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          intent: res.detected_intent,
        },
      ]);
      speakText(res.assistant_speech, res.language);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text:
            language === 'ta'
              ? 'மன்னிக்கவும், தங்களின் கோரிக்கையை செயல்படுத்த முடியவில்லை.'
              : 'Sorry, could not process your request. Is the backend running?',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const samplePrompts =
    language === 'ta'
      ? [
          'பொருட்கள் இருப்பு என்ன?',
          'காலியிடங்கள் என்ன?',
          'எனது முன்பதிவு நிலை',
          'முன்பதிவு செய்',
          'ஆம்',
          'Switch to English',
        ]
      : [
          'What ration items are available?',
          'What slots are open?',
          'My booking status',
          'Book ration',
          'Yes',
          'தமிழுக்கு மாறு',
        ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-gradient-to-r from-emerald-900 to-emerald-800 text-white p-6 sm:p-8 rounded-3xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <div className="inline-flex items-center gap-2 bg-emerald-700/80 px-3 py-1 rounded-full text-xs font-bold text-amber-200 mb-2">
            <Radio className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span>
              {voiceConfig?.is_live_configured
                ? 'Live Telephony Connected'
                : 'Local Offline Voice Simulator (Not a live cellular call)'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{t.voiceHelpline}</h1>
          <p className="text-xs sm:text-sm text-emerald-100 mt-1 max-w-xl">
            {language === 'ta'
              ? 'தமிழ் அல்லது ஆங்கிலத்தில் பேசி இருப்பு அறியலாம். தனிப்பட்ட முன்பதிவு விவரங்களுக்கு அடையாள சரிபார்ப்பு அவசியம்.'
              : 'Uses the exact same backend stock, slot, and booking rules. Identity verification is required before private lookups or bookings.'}
          </p>
        </div>

        <div className="bg-emerald-950/80 border border-emerald-700 p-4 rounded-2xl text-xs space-y-2 w-full md:w-auto shrink-0">
          <div className="flex items-center justify-between gap-4">
            <span className="text-emerald-300 font-semibold">Live Phone Number:</span>
            <span className="font-mono font-bold text-amber-300">
              {voiceConfig?.service_phone_number || 'Not configured'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 text-[11px]">
            <span className="text-stone-300">Gateway Mode:</span>
            <span
              className={`px-2 py-0.5 rounded-full font-bold ${
                voiceConfig?.is_live_configured
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {voiceConfig?.is_live_configured ? 'Live Verified' : 'Offline Simulator'}
            </span>
          </div>
        </div>
      </div>

      {/* Optional Caller Identity Verification Panel */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col gap-3">
        <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold">
            {isVerified ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full">
                <CheckCircle2 className="w-4 h-4" />
                {language === 'ta' ? 'அடையாளம் உறுதி செய்யப்பட்டது' : 'Session Identity Verified'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-900 bg-amber-50 px-2.5 py-1 rounded-full">
                <ShieldCheck className="w-4 h-4" />
                {language === 'ta'
                  ? 'சரிபார்க்கப்படாத அமர்வு (பொது இருப்பு மட்டும்)'
                  : 'Unverified session (public stock & slots only)'}
              </span>
            )}
          </div>
          {!isVerified && (
            <button
              onClick={() => setShowVerify(!showVerify)}
              className="text-emerald-800 font-bold hover:underline"
            >
              {showVerify
                ? language === 'ta' ? 'மறை' : 'Hide verification'
                : language === 'ta' ? 'ரேஷன் அட்டை மூலம் சரிபார்' : 'Verify caller identity'}
            </button>
          )}
        </div>

        {showVerify && !isVerified && (
          <form onSubmit={handleVerifyCaller} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-stone-100">
            <input
              type="text"
              value={verifyCard}
              onChange={(e) => setVerifyCard(e.target.value)}
              placeholder="Ration Card (e.g. TN04-2024-8931)"
              className="px-3 py-2 border border-stone-300 rounded-xl text-xs font-mono uppercase"
              required
            />
            <input
              type="tel"
              value={verifyPhone}
              onChange={(e) => setVerifyPhone(e.target.value)}
              placeholder="Registered Phone (e.g. 9876543210)"
              className="px-3 py-2 border border-stone-300 rounded-xl text-xs font-mono"
              required
            />
            <button
              type="submit"
              disabled={verifying}
              className="bg-emerald-800 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs disabled:opacity-50"
            >
              {verifying ? 'Verifying...' : 'Verify Identity'}
            </button>
          </form>
        )}
      </div>

      {/* Main Conversation Box */}
      <div className="bg-white rounded-3xl border border-stone-200 shadow-md overflow-hidden flex flex-col h-[500px]">
        <div className="p-4 bg-stone-50 border-b border-stone-200 flex justify-between items-center text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold text-stone-700">AI Assistant Session (Simulator)</span>
            {isSpeaking && (
              <span className="flex items-center gap-1 text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full font-bold text-[10px]">
                <Volume2 className="w-3 h-3 animate-bounce" /> Speaking...
              </span>
            )}
          </div>
          <button
            onClick={() => initSession(language === 'ta' ? 'en' : 'ta')}
            className="flex items-center gap-1 text-stone-700 hover:text-stone-950 font-bold bg-white px-2.5 py-1 rounded-lg border border-stone-200 shadow-sm"
          >
            <Globe className="w-3 h-3 text-emerald-700" />
            <span>Switch to {language === 'ta' ? 'English' : 'தமிழ்'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-stone-50/30">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] p-4 rounded-2xl text-sm leading-relaxed shadow-sm ${
                  m.sender === 'user'
                    ? 'bg-emerald-800 text-white rounded-tr-none'
                    : 'bg-white text-stone-900 border border-stone-200 rounded-tl-none'
                }`}
              >
                <p>{m.text}</p>
                {m.intent && (
                  <span className="inline-block mt-2 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-100 font-mono">
                    Intent: {m.intent}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-stone-400 mt-1 px-1">{m.timestamp}</span>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-stone-500 text-xs italic p-2 bg-white rounded-xl border border-stone-200 w-fit">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              <span>Processing via backend services...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="px-4 py-2 bg-stone-50 border-t border-stone-200 flex gap-2 overflow-x-auto text-xs shrink-0">
          <span className="text-stone-400 font-bold py-1 shrink-0">Try:</span>
          {samplePrompts.map((prompt, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(prompt)}
              className="bg-white hover:bg-emerald-50 hover:border-emerald-300 text-stone-700 px-3 py-1 rounded-full border border-stone-200 whitespace-nowrap transition font-medium"
            >
              {prompt}
            </button>
          ))}
        </div>

        <div className="p-3 sm:p-4 bg-white border-t border-stone-200 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSpeechRecognition}
            className={`p-3 rounded-2xl transition shadow-sm ${
              isListening
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
            }`}
            title="Click to speak in browser (optional)"
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-emerald-800" />}
          </button>
          <input
            type="text"
            value={inputTranscript}
            onChange={(e) => setInputTranscript(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder={
              language === 'ta'
                ? 'தமிழில் தட்டச்சு செய்யவும் அல்லது பேசவும்...'
                : 'Type or speak in Tamil or English...'
            }
            className="flex-1 px-4 py-3 border border-stone-300 rounded-2xl text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={!inputTranscript.trim() || loading}
            className="p-3 bg-emerald-800 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-2xl transition shadow"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
