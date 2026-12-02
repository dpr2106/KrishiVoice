const { analyzeTranscript } = require('./nluEngine');
const db = require('../db/database');

function getLiveContextForAi() {
  const providers = db
    .prepare(
      `SELECT id, owner_name, equipment_type, equipment_model, horsepower, hourly_rate, location_zone, phone_number
       FROM providers WHERE is_available = 1 ORDER BY hourly_rate ASC`
    )
    .all();
  const recentBookings = db
    .prepare(
      `SELECT b.id, b.requested_equipment, b.timeframe, b.location, b.status, b.eta_minutes, p.owner_name
       FROM bookings b LEFT JOIN providers p ON b.matched_provider_id = p.id
       ORDER BY b.id DESC LIMIT 5`
    )
    .all();
  return { providers, recentBookings };
}

/**
 * Transcribe captured microphone audio using Groq Whisper (whisper-large-v3-turbo).
 * Auto-detects English, Hindi, Telugu, Tamil, and code-switched rural speech.
 */
async function transcribeAudioWithGroq(audioPayload) {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey || !groqKey.trim() || !audioPayload?.base64Data) {
    return null;
  }

  try {
    const base64Body = audioPayload.base64Data.includes(',')
      ? audioPayload.base64Data.split(',')[1]
      : audioPayload.base64Data;
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length < 400) return null;

    const formData = new FormData();
    const cleanMime = (audioPayload.mimeType || 'audio/webm').split(';')[0];
    const ext = cleanMime.includes('mp4') ? 'mp4' : cleanMime.includes('ogg') ? 'ogg' : 'webm';
    const blob = new Blob([buffer], { type: cleanMime });
    formData.append('file', blob, `voice.${ext}`);
    formData.append('model', 'whisper-large-v3-turbo');
    formData.append(
      'prompt',
      'Indian farmer speaking English, Hindi, Telugu, or Tamil about tractor, cultivator, harvester, trolley, hours, minutes, acres, wheat, paddy.'
    );

    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey.trim()}`
      },
      body: formData
    });

    if (!response.ok) {
      throw new Error(`Groq Whisper status ${response.status}`);
    }

    const data = await response.json();
    const text = (data?.text || '').trim();
    const silenceNoise = new Set(['thank you.', 'thank you', 'thanks for watching.', 'you', '.', '...']);
    if (!text || silenceNoise.has(text.toLowerCase())) {
      return null;
    }
    return text;
  } catch (err) {
    console.warn('Groq Whisper transcription fallback:', err.message);
    return null;
  }
}

/**
 * Full Conversational AI Brain:
 * Responds naturally to EVERY word the farmer says — whether booking equipment,
 * asking follow-up questions about fuel/drivers/crops, bargaining/checking rates,
 * greeting, or speaking English/Hindi/Telugu/Tamil — using real conversation history.
 */
async function extractBookingIntent(
  transcript,
  previousContext = null,
  { language = 'en', autoLocation = null, history = [] } = {}
) {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const { providers, recentBookings } = getLiveContextForAi();

  const langHint =
    language === 'hi'
      ? 'Hindi'
      : language === 'te'
      ? 'Telugu'
      : language === 'ta'
      ? 'Tamil'
      : 'Match the exact language of the farmer message (reply in English if they spoke English, Hindi if Hindi, Telugu if Telugu, Tamil if Tamil).';

  const buildSystemPrompt = () => `You are KrishiVoice, a real, warm, intelligent voice assistant for Indian farmers.
You MUST respond directly and naturally to EVERY word the farmer says — never give generic canned refusals.

Live available machinery in database (sorted cheapest first):
${JSON.stringify(providers)}

Recent bookings in database:
${JSON.stringify(recentBookings)}

Auto-detected farmer city (use automatically if farmer didn't name another city): ${autoLocation || 'null'}
Extracted booking state so far: ${JSON.stringify(previousContext || {})}
Reply language preference: ${langHint} (if the farmer clearly speaks Tamil/Telugu/Hindi/English, match their language naturally!).

Determine the intent:
- "book_equipment": farmer wants to rent/book a machine, OR is answering/updating a booking detail (hours, minutes, location, crop, acres, timing, attachments)
- "browse_equipment": farmer asks to list/see available machines
- "check_bookings": farmer asks about their existing booking or ETA
- "check_price": farmer asks about prices/rates for equipment
- "check_weather": farmer asks about weather/rain/ploughing conditions
- "cancel_booking": farmer wants to cancel a booking
- "general_chat": farmer is greeting, asking a general question (e.g., "does it include driver/fuel?", "what can you do?", "tell me about paddy cultivation", "why is it ₹620?", casual talk), or anything conversational!

Extract & merge with "Extracted booking state so far":
- equipment_type: string or null (normalize typos/slang like "culti"/"cilti" -> "cultivator")
- specification: string or null (attachments, HP, driver/fuel needs, job details)
- location: capitalized city/village name or null (use autoLocation if farmer didn't name another)
- acres: number or null
- crop: string or null (normalize STT typos like "meat" -> "wheat")
- duration_minutes: integer or null (convert hours to minutes: e.g. "6 hours" / "6 ghante" / "6 mani neram" / "6 gantalu" -> 360)
- duration_hours: number or null (duration_minutes / 60)
- timeframe: string or null (only if stated OR if replying with duration/specs in an active booking follow-up -> infer "today")
- ai_reply: REQUIRED. Write a warm, direct, conversational 1–3 sentence spoken reply responding specifically to what the farmer just said!
  * If intent is "general_chat": directly answer their exact question using real farming knowledge + live DB prices/owners, and warmly invite them to book whenever ready.
  * If intent is "book_equipment" and missing equipment/location/timeframe: acknowledge their exact words, share the cheapest matching seller & ₹/hr rate from the DB above (and area cost estimate if acres given), and ask ONLY what's missing naturally.
  * If intent is "book_equipment" and ready to book (equipment + location + timeframe all present): write a warm confirmation mentioning the exact machine, owner name, duration/cost, and that the owner has been notified.

Return ONLY strict JSON with keys:
intent, equipment_type, specification, location, acres, crop, duration_minutes, duration_hours, timeframe, ai_reply.`;

  if (groqKey && groqKey.trim()) {
    try {
      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.content)
            .map((m) => ({ role: m.role, content: String(m.content) }))
        : [];

      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey.trim()}`
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-20b',
          temperature: 0.3,
          messages: [
            { role: 'system', content: buildSystemPrompt() },
            ...safeHistory,
            { role: 'user', content: `Farmer just said: "${transcript}". Reply ONLY with raw valid json.` }
          ]
        })
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Groq API status ${response.status}: ${errBody.slice(0, 140)}`);
      }
      const data = await response.json();
      const raw = data?.choices?.[0]?.message?.content;
      if (!raw) throw new Error('Empty Groq response');

      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON found in Groq response');
      const parsed = JSON.parse(jsonMatch[0]);
      const localFallback = analyzeTranscript(transcript, previousContext);

      const mins =
        localFallback.duration_minutes ||
        parsed.duration_minutes ||
        previousContext?.duration_minutes ||
        null;
      const hrs =
        parsed.duration_hours ||
        (mins ? Number((mins / 60).toFixed(2)) : previousContext?.duration_hours || null);
      const finalLocation =
        parsed.location || previousContext?.location || localFallback.location || autoLocation || null;

      return {
        provider: 'groq_ai',
        intent: parsed.intent || (previousContext ? 'book_equipment' : 'general_chat'),
        confidence: 0.96,
        equipment_type:
          parsed.equipment_type || previousContext?.equipment_type || localFallback.equipment_type || null,
        specification: parsed.specification || previousContext?.specification || null,
        timeframe:
          parsed.timeframe || previousContext?.timeframe || localFallback.timeframe || null,
        location: finalLocation,
        acres: parsed.acres || previousContext?.acres || localFallback.acres || null,
        crop: parsed.crop || previousContext?.crop || localFallback.crop || null,
        duration_minutes: mins,
        duration_hours: hrs,
        conversational_reply: parsed.ai_reply || null
      };
    } catch (err) {
      console.warn('Groq fallback:', err.message);
    }
  }

  if (geminiKey && geminiKey.trim()) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${buildSystemPrompt()}\n\nFarmer just said: "${transcript}"` }] }],
            generationConfig: {
              temperature: 0.3,
              responseMimeType: 'application/json'
            }
          })
        }
      );

      if (!response.ok) throw new Error(`Gemini API status ${response.status}`);
      const data = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Empty Gemini response');

      const parsed = JSON.parse(rawText);
      const localFallback = analyzeTranscript(transcript, previousContext);
      const mins =
        localFallback.duration_minutes ||
        parsed.duration_minutes ||
        previousContext?.duration_minutes ||
        null;
      const hrs =
        parsed.duration_hours ||
        (mins ? Number((mins / 60).toFixed(2)) : previousContext?.duration_hours || null);

      return {
        provider: 'gemini_flash',
        intent: parsed.intent || (previousContext ? 'book_equipment' : 'general_chat'),
        confidence: 0.95,
        equipment_type: parsed.equipment_type || previousContext?.equipment_type || null,
        specification: parsed.specification || previousContext?.specification || null,
        timeframe: parsed.timeframe || previousContext?.timeframe || null,
        location: parsed.location || previousContext?.location || autoLocation || null,
        acres: parsed.acres || previousContext?.acres || null,
        crop: parsed.crop || previousContext?.crop || null,
        duration_minutes: mins,
        duration_hours: hrs,
        conversational_reply: parsed.ai_reply || null
      };
    } catch (err) {
      console.warn('Gemini fallback:', err.message);
    }
  }

  const local = analyzeTranscript(transcript, previousContext);
  if (!local.location && autoLocation && local.intent === 'book_equipment') {
    local.location = autoLocation;
  }
  return {
    provider: 'local_dynamic_nlu',
    ...local,
    conversational_reply: null
  };
}

module.exports = { extractBookingIntent, transcribeAudioWithGroq };
