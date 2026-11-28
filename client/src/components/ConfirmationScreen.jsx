import React, { useEffect, useState, useRef } from 'react';
import {
  CheckCircle2,
  PhoneCall,
  Volume2,
  RotateCcw,
  Share2,
  Clock,
  Truck
} from 'lucide-react';
import { fetchBookingById } from '../services/api';

export function ConfirmationScreen({ booking, ttsMessage, language = 'en', onSpeak, onReset }) {
  const [liveBooking, setLiveBooking] = useState(booking);
  const announcedAcceptedRef = useRef(false);

  // Poll every 3s for real-time Partner Acceptance + ETA
  useEffect(() => {
    if (!booking?.id) return;
    const interval = setInterval(async () => {
      try {
        const updated = await fetchBookingById(booking.id);
        if (updated) {
          setLiveBooking((prev) => ({
            ...prev,
            ...updated,
            provider: prev?.provider || {
              owner_name: updated.owner_name,
              phone_number: updated.phone_number
            }
          }));

          if (updated.status === 'accepted' && !announcedAcceptedRef.current) {
            announcedAcceptedRef.current = true;
            const eta = updated.eta_minutes || 15;
            const owner = updated.owner_name || booking.provider?.owner_name;
            const msg =
              language === 'hi'
                ? `खुशखबरी भाई! ${owner} ने आपकी बुकिंग स्वीकार कर ली है और ${eta} मिनट में आ रहे हैं।`
                : language === 'te'
                ? `శుభవార్త! ${owner} గారు మీ బుకింగ్ అంగీకరించారు మరియు ${eta} నిమిషాల్లో వస్తున్నారు.`
                : `Great news! ${owner} accepted your request and is arriving in ${eta} minutes.`;
            if (onSpeak) onSpeak(msg);
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [booking, language, onSpeak]);

  if (!liveBooking) return null;

  const isAccepted = liveBooking.status === 'accepted';
  const isCompleted = liveBooking.status === 'completed';

  return (
    <div className="min-h-screen bg-[#1B5E20] text-white flex flex-col items-center justify-between p-6">
      <div className="w-full max-w-md flex justify-between items-center pt-2">
        <span className="font-semibold text-lg tracking-wide">🌾 KrishiVoice</span>
        <span
          className={`text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1.5 ${
            isAccepted
              ? 'bg-emerald-400 text-emerald-950'
              : 'bg-white/20 text-white'
          }`}
        >
          {isAccepted ? (
            <>
              <Truck className="w-3.5 h-3.5" />
              Arriving in {liveBooking.eta_minutes || 15} min
            </>
          ) : isCompleted ? (
            'Job Completed'
          ) : (
            <>
              <Clock className="w-3.5 h-3.5 animate-pulse" />
              Waiting for Owner
            </>
          )}
        </span>
      </div>

      <div className="w-full max-w-md flex flex-col items-center text-center my-auto py-6">
        <div className="animate-check-pop bg-white text-[#2E7D32] rounded-full p-4 shadow-2xl mb-5">
          <CheckCircle2 className="w-16 h-16 stroke-[2.3]" />
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold mb-2">
          {isAccepted
            ? `Owner En Route (${liveBooking.eta_minutes || 15} min)`
            : 'Booking Dispatched!'}
        </h1>
        <p className="text-green-100 text-sm sm:text-base mb-6 px-2">{ttsMessage}</p>

        {/* Minimal High-Contrast Receipt Card */}
        <div className="w-full bg-white text-gray-900 rounded-2xl p-5 shadow-xl text-left space-y-3.5">
          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <span className="text-xs text-gray-500 uppercase font-bold">Equipment</span>
            <span className="text-base font-bold capitalize text-[#1B5E20]">
              {liveBooking.equipment_type}
              {liveBooking.equipment_model ? ` • ${liveBooking.equipment_model}` : ''}
            </span>
          </div>

          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <span className="text-xs text-gray-500 uppercase font-bold">When</span>
            <span className="text-sm font-semibold capitalize">
              {liveBooking.timeframe}
              {liveBooking.duration_minutes ? ` • ${liveBooking.duration_minutes} min` : ''}
            </span>
          </div>

          {liveBooking.specification && (
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <span className="text-xs text-gray-500 uppercase font-bold">Requirement</span>
              <span className="text-sm font-semibold capitalize">{liveBooking.specification}</span>
            </div>
          )}

          <div className="flex justify-between items-center border-b border-gray-100 pb-3">
            <span className="text-xs text-gray-500 uppercase font-bold">Location</span>
            <span className="text-sm font-semibold capitalize">{liveBooking.location}</span>
          </div>

          {liveBooking.estimated_cost && (
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <span className="text-xs text-gray-500 uppercase font-bold">
                Est. Cost ({liveBooking.acres} ac)
              </span>
              <span className="text-base font-bold text-[#1B5E20]">
                ₹{liveBooking.estimated_cost}
              </span>
            </div>
          )}

          <div className="pt-1">
            <span className="text-xs text-gray-500 uppercase font-bold block mb-1.5">
              Assigned Partner
            </span>
            <div className="flex items-center justify-between bg-green-50 p-3 rounded-xl border border-green-200/60">
              <div>
                <p className="font-bold text-gray-900">
                  {liveBooking.provider?.owner_name || liveBooking.owner_name}
                </p>
                <p className="text-xs text-[#1B5E20] font-semibold">
                  {liveBooking.provider?.phone_number || liveBooking.phone_number}
                </p>
              </div>
              <a
                href={`tel:${liveBooking.provider?.phone_number || liveBooking.phone_number}`}
                className="bg-[#1B5E20] text-white p-3 rounded-full shadow hover:bg-[#2E7D32]"
                aria-label="Call provider"
              >
                <PhoneCall className="w-5 h-5" />
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full max-w-md flex flex-col gap-2.5 pb-4">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(
            `🌾 KrishiVoice Booking Confirmed!\nEquipment: ${liveBooking.equipment_type}\nWhen: ${liveBooking.timeframe}\nLocation: ${liveBooking.location}\nOwner: ${liveBooking.provider?.owner_name || liveBooking.owner_name} (${liveBooking.provider?.phone_number || liveBooking.phone_number})`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full bg-[#25D366] hover:bg-[#20BD5A] text-white font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow transition"
        >
          <Share2 className="w-5 h-5" />
          Share Receipt on WhatsApp
        </a>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => onSpeak && onSpeak(ttsMessage)}
            className="flex-1 bg-white/15 hover:bg-white/25 text-white font-semibold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 transition"
          >
            <Volume2 className="w-5 h-5" />
            Hear Again
          </button>
          <button
            type="button"
            onClick={onReset}
            className="flex-1 bg-white text-[#1B5E20] hover:bg-green-50 font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 transition"
          >
            <RotateCcw className="w-5 h-5" />
            New Booking
          </button>
        </div>
      </div>
    </div>
  );
}
