import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Globe,
  Volume2,
  Sparkles,
  AlertCircle,
  Mic,
  Tractor,
  CalendarCheck,
  Briefcase,
  CheckCircle2,
  WifiOff,
  MapPin,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { MicButton } from './components/MicButton';
import { ConfirmationScreen } from './components/ConfirmationScreen';
import { TrustFeed } from './components/TrustFeed';
import { WeatherAdvisory } from './components/WeatherAdvisory';
import { EquipmentCatalog } from './components/EquipmentCatalog';
import { BookingsHistory } from './components/BookingsHistory';
import { PartnerPortal } from './components/PartnerPortal';
import { useSpeech } from './hooks/useSpeech';
import { submitVoiceBooking, fetchRecentBookings, fetchAdvisory } from './services/api';
import {
  getOfflineQueue,
  enqueueOfflineRequest,
  clearOfflineQueue
} from './services/offlineQueue';

const UI_COPY = {
  en: {
    promptIdle: 'Hold & Speak',
    subtitleIdle: 'दबाकर बोलें • నొక్కి మాట్లాడండి',
    listening: 'Listening... Speak now',
    processing: 'Finding nearest partner...',
    examples: [
      'I need a tractor tomorrow morning for my 2-acre field in Pune',
      'Harvester today evening in Indore',
      'How much does a harvester cost?',
      'How is the weather tomorrow?'
    ]
  },
  hi: {
    promptIdle: 'दबाकर बोलें',
    subtitleIdle: 'Hold mic & speak in Hindi or English',
    listening: 'सुन रहे हैं... अभी बोलें',
    processing: 'नज़दीकी मालिक खोज रहे हैं...',
    examples: [
      'Mujhe 2 acre ke liye kal subah Jaipur mein tractor chahiye',
      'Aaj shaam Lucknow mein cultivator chahiye',
      'Tractor ka rate kya hai?'
    ]
  },
  te: {
    promptIdle: 'నొక్కి మాట్లాడండి',
    subtitleIdle: 'Hold mic & speak in Telugu or English',
    listening: 'వింటున్నాము... ఇప్పుడు మాట్లాడండి',
    processing: 'దగ్గరలోని యజమానిని వెతుకుతున్నాము...',
    examples: [
      'Repu udayam Hyderabad lo tiller kavali',
      'Harvester today evening in Indore',
      'I need a cultivator next monday in Lucknow'
    ]
  },
  ta: {
    promptIdle: 'அழுத்திப் பேசவும்',
    subtitleIdle: 'Tap mic & speak in Tamil or English',
    listening: 'கேட்கிறது... இப்போது பேசுங்கள்',
    processing: 'அருகிலுள்ள உரிமையாளரை தேடுகிறோம்...',
    examples: [
      'Enakku 6 mani neram tractor venum',
      'Nalai kalai 2 acre paddy cultivator venum',
      'Harvester today evening in Chennai'
    ]
  }
};

export default function App() {
  const [view, setView] = useState('farmer'); // farmer | partner
  const [activeTab, setActiveTab] = useState('voice'); // voice | equipment | bookings
  const [language, setLanguage] = useState('en');
  const [uiState, setUiState] = useState('IDLE'); // IDLE | LISTENING | PROCESSING | CONFIRMED | INFO | ERROR_RECOVERY
  const [bookings, setBookings] = useState([]);
  const [advisory, setAdvisory] = useState(null);
  const [confirmedData, setConfirmedData] = useState(null);
  const [infoMessage, setInfoMessage] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [heardTranscript, setHeardTranscript] = useState('');
  const [dealAnalysis, setDealAnalysis] = useState(null);
  const [partialContext, setPartialContext] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);
  const [manualText, setManualText] = useState('');
  const [showDemoDrawer, setShowDemoDrawer] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlineCount, setOfflineCount] = useState(() => getOfflineQueue().length);
  const [autoLocation, setAutoLocation] = useState(null);

  const autoStopHandlerRef = useRef(null);

  const {
    isSupported,
    noiseFilterActive,
    liveTranscript,
    startListening,
    stopListening,
    speak
  } = useSpeech(language, {
    onAutoSilence: () => {
      if (autoStopHandlerRef.current) {
        autoStopHandlerRef.current();
      }
    }
  });

  const loadBookings = useCallback(async () => {
    try {
      const list = await fetchRecentBookings(15);
      setBookings(list);
    } catch (err) {
      console.error('Could not load bookings:', err);
    }
  }, []);

  // Quietly detect location on load: try fast IP-geo immediately, upgrade with GPS if granted
  useEffect(() => {
    let gpsResolved = false;

    // 1. Fast IP-based city fallback (works even if GPS is denied/slow)
    fetch('https://get.geojs.io/v1/ip/geo.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!gpsResolved && data?.city) {
          setAutoLocation(data.city);
        }
      })
      .catch(() => { });

    // 2. Precise browser GPS + Nominatim reverse geocode
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          if (resp.ok) {
            const data = await resp.json();
            const village =
              data?.address?.suburb ||
              data?.address?.village ||
              data?.address?.town ||
              data?.address?.city;
            if (village) {
              gpsResolved = true;
              setAutoLocation(village);
            }
          }
        } catch {
          // Keep IP-geo city
        }
      },
      () => {
        // Keep IP-geo city
      },
      { timeout: 5000 }
    );
  }, []);

  // Auto-sync offline queue when connectivity returns
  useEffect(() => {
    const syncQueue = async () => {
      const queue = getOfflineQueue();
      if (queue.length === 0) return;

      for (const item of queue) {
        try {
          await submitVoiceBooking({
            transcript: item.transcript,
            language: item.language,
            autoLocation
          });
        } catch {
          return;
        }
      }
      clearOfflineQueue();
      setOfflineCount(0);
      loadBookings();
      speak('Internet restored. Your offline booking request has been synced.');
    };

    const handleOnline = () => {
      setIsOnline(true);
      syncQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [loadBookings, speak, autoLocation]);

  useEffect(() => {
    loadBookings();
    fetchAdvisory(autoLocation).then(setAdvisory).catch(console.error);
  }, [loadBookings, autoLocation]);

  const processTranscript = useCallback(
    async (transcriptText, audioPayload = null) => {
      const cleaned = (transcriptText || '').trim();
      if (!cleaned && !audioPayload) {
        setUiState('ERROR_RECOVERY');
        const msg = 'I did not hear anything. Please tap the mic and speak clearly.';
        setRecoveryMessage(msg);
        speak(msg);
        return;
      }

      setActiveTab('voice');

      if (!navigator.onLine) {
        const next = enqueueOfflineRequest({ transcript: cleaned, language });
        setOfflineCount(next.length);
        const offlineMsg =
          'No internet connection. Your voice request is saved offline and will book automatically once connected.';
        setInfoMessage(offlineMsg);
        setUiState('INFO');
        speak(offlineMsg);
        return;
      }

      setUiState('PROCESSING');
      try {
        const res = await submitVoiceBooking({
          transcript: cleaned,
          audioPayload,
          context: partialContext,
          language,
          autoLocation,
          history: chatHistory
        });

        const userUtterance = res.transcript || cleaned;
        if (userUtterance || res.tts_message) {
          setChatHistory((prev) =>
            [
              ...prev,
              ...(userUtterance ? [{ role: 'user', content: userUtterance }] : []),
              ...(res.tts_message ? [{ role: 'assistant', content: res.tts_message }] : [])
            ].slice(-8)
          );
        }

        if (res.status === 'confirmed') {
          setConfirmedData({
            booking: res.booking,
            ttsMessage: res.tts_message
          });
          setInfoMessage('');
          setDealAnalysis(null);
          setPartialContext(null);
          setChatHistory([]);
          setRecoveryMessage('');
          setUiState('CONFIRMED');
          speak(res.tts_message);
          loadBookings();
        } else if (res.status === 'info') {
          setInfoMessage(res.tts_message);
          setHeardTranscript(res.transcript || '');
          if (res.intent !== 'general_chat') {
            setDealAnalysis(null);
            setPartialContext(null);
          }
          setRecoveryMessage('');
          setUiState('INFO');
          speak(res.tts_message);
          if (res.ui_action === 'open_equipment') {
            setActiveTab('equipment');
          } else if (res.ui_action === 'open_bookings') {
            setActiveTab('bookings');
            loadBookings();
          } else if (res.intent === 'cancel_booking') {
            loadBookings();
          }
        } else if (res.status === 'incomplete') {
          setPartialContext(res.extracted);
          setDealAnalysis(res.deal_analysis || null);
          setHeardTranscript(res.transcript || '');
          setRecoveryMessage(res.tts_message);
          setUiState('ERROR_RECOVERY');
          speak(res.tts_message);
        } else if (res.status === 'no_provider') {
          setPartialContext(null);
          setRecoveryMessage(res.tts_message);
          setUiState('ERROR_RECOVERY');
          speak(res.tts_message);
        } else {
          setRecoveryMessage(res.tts_message || 'Please try speaking again.');
          setUiState('ERROR_RECOVERY');
          speak(res.tts_message || 'Please try speaking again.');
        }
      } catch (err) {
        console.error('Booking error:', err);
        const next = enqueueOfflineRequest({ transcript: cleaned, language });
        setOfflineCount(next.length);
        const msg =
          'Connection issue detected. Request saved to offline queue and will auto-sync.';
        setRecoveryMessage(msg);
        setUiState('ERROR_RECOVERY');
        speak(msg);
      }
    },
    [language, partialContext, chatHistory, speak, loadBookings, autoLocation, isSupported, startListening]
  );

  const handleStartListening = async () => {
    const started = await startListening();
    if (started) {
      setUiState('LISTENING');
    } else {
      setUiState('ERROR_RECOVERY');
      setRecoveryMessage('Microphone unavailable in this browser. Use Demo & Text Fallback below.');
      setShowDemoDrawer(true);
    }
  };

  const handleStopListening = useCallback(async () => {
    const { transcript, audioPayload } = await stopListening();
    processTranscript(transcript || liveTranscript, audioPayload);
  }, [stopListening, processTranscript, liveTranscript]);

  useEffect(() => {
    autoStopHandlerRef.current = handleStopListening;
  }, [handleStopListening]);

  const handleToggleMic = () => {
    if (uiState === 'LISTENING') {
      handleStopListening();
    } else {
      handleStartListening();
    }
  };

  const handleReset = useCallback(() => {
    setUiState('IDLE');
    setConfirmedData(null);
    setDealAnalysis(null);
    setHeardTranscript('');
    setInfoMessage('');
    setRecoveryMessage('');
    setPartialContext(null);
    setChatHistory([]);
  }, []);

  // Dedicated Partner Portal View
  if (view === 'partner') {
    return <PartnerPortal onBackToFarmer={() => { setView('farmer'); loadBookings(); }} />;
  }

  // Live Farmer Confirmation Screen with real-time Owner ETA polling
  if (uiState === 'CONFIRMED' && confirmedData) {
    return (
      <ConfirmationScreen
        booking={confirmedData.booking}
        ttsMessage={confirmedData.ttsMessage}
        language={language}
        onSpeak={speak}
        onReset={handleReset}
      />
    );
  }

  const copy = UI_COPY[language] || UI_COPY.en;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Clean Professional Header */}
      <header className="bg-[#1B5E20] text-white px-4 py-3 shadow-md sticky top-0 z-30">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="bg-white/15 w-9 h-9 rounded-xl flex items-center justify-center text-xl">
              🌾
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg leading-tight tracking-wide">
                KrishiVoice
              </h1>
              <p className="text-[10px] text-green-200 leading-none">
                {autoLocation ? (
                  <span className="inline-flex items-center gap-0.5">
                    <MapPin className="w-2.5 h-2.5" /> {autoLocation}
                  </span>
                ) : (
                  'Voice Farm Rentals'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switcher */}
            <div className="flex items-center gap-0.5 bg-white/15 rounded-xl p-1 text-[11px] font-semibold">
              <Globe className="w-3 h-3 ml-1 mr-0.5 text-green-200 hidden sm:block" />
              {[
                { code: 'en', label: 'EN' },
                { code: 'hi', label: 'हिं' },
                { code: 'te', label: 'తె' },
                { code: 'ta', label: 'த' }
              ].map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`px-2 py-1 rounded-lg transition ${language === lang.code
                      ? 'bg-white text-[#1B5E20] shadow-xs'
                      : 'text-white hover:bg-white/10'
                    }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>

            {/* Subtle Partner Portal Link (Only Equipment Owners Sign In/Up) */}
            <button
              type="button"
              onClick={() => setView('partner')}
              className="flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-xl transition"
            >
              <Briefcase className="w-3.5 h-3.5" />
              Partner
            </button>
          </div>
        </div>
      </header>

      {/* Offline Status Banner */}
      {(!isOnline || offlineCount > 0) && (
        <div className="bg-amber-500 text-white text-xs font-semibold px-4 py-1.5 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          {!isOnline
            ? `Offline Mode Active • ${offlineCount} queued`
            : `Syncing ${offlineCount} queued offline request(s)...`}
        </div>
      )}

      {/* Main Farmer Content (Zero Signup Required) */}
      <main className="flex-1">
        {activeTab === 'voice' && (
          <div className="max-w-md mx-auto px-4 pt-4 pb-24 flex flex-col items-center text-center">
            <WeatherAdvisory advisory={advisory} />

            <MicButton
              uiState={uiState}
              onStart={handleStartListening}
              onStop={handleStopListening}
              onToggle={handleToggleMic}
            />

            <div className="min-h-[64px] w-full flex flex-col items-center justify-center">
              {uiState === 'IDLE' && (
                <>
                  <p className="text-2xl font-extrabold text-gray-900 tracking-tight">
                    {copy.promptIdle}
                  </p>
                  <p className="text-xs text-gray-500 mt-1 font-medium">{copy.subtitleIdle}</p>
                </>
              )}

              {uiState === 'LISTENING' && (
                <>
                  <p className="text-xl font-bold text-[#1B5E20] animate-pulse">
                    {copy.listening}
                  </p>
                  {noiseFilterActive && (
                    <span className="text-[11px] font-semibold bg-green-100 text-[#1B5E20] px-2.5 py-0.5 rounded-full mt-1">
                      Outdoor Wind & Noise Filter Active
                    </span>
                  )}
                  <p className="text-sm text-gray-700 mt-1.5 italic max-w-xs bg-white px-3 py-1 rounded-full shadow-xs">
                    {liveTranscript ? `"${liveTranscript}"` : 'Speak clearly, then tap mic to send'}
                  </p>
                </>
              )}

              {uiState === 'PROCESSING' && (
                <p className="text-lg font-bold text-[#1B5E20]">{copy.processing}</p>
              )}

              {uiState === 'INFO' && (
                <div className="bg-green-50 border border-green-300 rounded-2xl p-3.5 text-left w-full flex items-start gap-2.5 shadow-sm">
                  <Sparkles className="w-5 h-5 text-[#1B5E20] shrink-0 mt-0.5" />
                  <div className="flex-1">
                    {heardTranscript && (
                      <p className="text-[11px] text-green-700 italic mb-1">
                        Heard: “{heardTranscript}”
                      </p>
                    )}
                    <p className="text-sm font-semibold text-[#1B5E20]">{infoMessage}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speak(infoMessage)}
                    className="text-[#1B5E20] hover:bg-green-100 p-1.5 rounded-lg"
                    aria-label="Replay answer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              )}

              {uiState === 'ERROR_RECOVERY' && (
                <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 text-left w-full flex flex-col gap-2.5 shadow-sm">
                  {dealAnalysis && (
                    <div className="bg-white rounded-xl p-3 border border-green-200 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#1B5E20]">
                          Cheapest Match ({dealAnalysis.sellers_analyzed} sellers checked)
                        </p>
                        <p className="text-sm font-bold text-gray-900">
                          {dealAnalysis.equipment_model} • {dealAnalysis.owner_name}
                        </p>
                        <p className="text-xs text-gray-600">
                          Est. {dealAnalysis.prescribed_hours} hrs @ ₹{dealAnalysis.hourly_rate}/hr
                        </p>
                      </div>
                      <span className="text-base font-extrabold text-[#1B5E20]">
                        ₹{dealAnalysis.estimated_cost}
                      </span>
                    </div>
                  )}
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      {heardTranscript && (
                        <p className="text-[11px] text-gray-500 italic mb-1">
                          Heard: “{heardTranscript}”
                        </p>
                      )}
                      <p className="text-sm font-semibold text-amber-900">{recoveryMessage}</p>
                      {partialContext && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {partialContext.equipment_type && (
                            <span className="inline-flex items-center gap-1 text-[11px] bg-green-100 text-[#1B5E20] font-semibold px-2 py-0.5 rounded-full capitalize">
                              <CheckCircle2 className="w-3 h-3" /> {partialContext.equipment_type}
                            </span>
                          )}
                          {partialContext.acres && (
                            <span className="inline-flex items-center gap-1 text-[11px] bg-green-100 text-[#1B5E20] font-semibold px-2 py-0.5 rounded-full">
                              <CheckCircle2 className="w-3 h-3" /> {partialContext.acres} acres {partialContext.crop || ''}
                            </span>
                          )}
                          {partialContext.location && (
                            <span className="inline-flex items-center gap-1 text-[11px] bg-green-100 text-[#1B5E20] font-semibold px-2 py-0.5 rounded-full capitalize">
                              <CheckCircle2 className="w-3 h-3" /> {partialContext.location}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => speak(recoveryMessage)}
                      className="text-amber-700 hover:text-amber-900 p-1.5 bg-amber-100 rounded-lg"
                      aria-label="Replay voice question"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="w-full">
              <TrustFeed bookings={bookings.slice(0, 8)} />
            </div>

            {/* Subtle Collapsible Demo / Text Fallback */}
            <div className="w-full mt-2">
              <button
                type="button"
                onClick={() => setShowDemoDrawer((prev) => !prev)}
                className="mx-auto inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-[#1B5E20] bg-white border border-gray-200 px-3.5 py-1.5 rounded-full shadow-2xs transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1B5E20]" />
                {isSupported ? 'Demo Prompts & Text Fallback' : 'Type or Tap Sample Prompt'}
                {showDemoDrawer ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {showDemoDrawer && (
                <div className="mt-3 bg-white rounded-2xl p-4 shadow-sm border border-gray-200 text-left">
                  <div className="flex flex-col gap-2">
                    {copy.examples.map((sample, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={uiState === 'PROCESSING'}
                        onClick={() => processTranscript(sample)}
                        className="text-left text-xs bg-green-50/80 hover:bg-green-100 text-[#1B5E20] font-medium px-3 py-2 rounded-xl border border-green-200/80 transition"
                      >
                        “{sample}”
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (manualText.trim()) {
                        processTranscript(manualText);
                        setManualText('');
                      }
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={manualText}
                      onChange={(e) => setManualText(e.target.value)}
                      placeholder="Type a voice command to test..."
                      className="flex-1 text-xs px-3 py-2 rounded-xl border border-gray-300 focus:outline-none focus:border-[#1B5E20]"
                    />
                    <button
                      type="submit"
                      disabled={!manualText.trim() || uiState === 'PROCESSING'}
                      className="bg-[#1B5E20] text-white text-xs font-bold px-3.5 py-2 rounded-xl hover:bg-[#2E7D32] disabled:opacity-40"
                    >
                      Send
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'equipment' && (
          <EquipmentCatalog onQuickBook={(prompt) => processTranscript(prompt)} />
        )}

        {activeTab === 'bookings' && (
          <BookingsHistory bookings={bookings} onRefresh={loadBookings} />
        )}
      </main>

      {/* Floating Hands-Free Voice Button when on Equipment/Bookings tabs */}
      {activeTab !== 'voice' && (
        <button
          type="button"
          onClick={() => {
            setActiveTab('voice');
            handleStartListening();
          }}
          aria-label="Speak command"
          className="fixed bottom-20 right-4 z-30 w-14 h-14 rounded-full bg-[#1B5E20] hover:bg-[#2E7D32] text-white shadow-xl flex items-center justify-center border-2 border-white transition active:scale-95"
        >
          <Mic className="w-6 h-6" />
        </button>
      )}

      {/* Clean 3-Tab Farmer Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] z-30">
        <div className="max-w-md mx-auto grid grid-cols-3">
          {[
            { id: 'voice', label: 'Voice Book', icon: Mic },
            { id: 'equipment', label: 'Equipment', icon: Tractor },
            { id: 'bookings', label: 'My Bookings', icon: CalendarCheck }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold transition ${active
                    ? 'text-[#1B5E20] bg-green-50/70 border-t-2 border-[#1B5E20]'
                    : 'text-gray-500 hover:text-gray-800'
                  }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 ${active ? 'stroke-[2.4]' : ''}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
