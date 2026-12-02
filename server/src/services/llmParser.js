const { analyzeTranscript } = require('./nluEngine');
const db = require('../db/database');

function getLiveInventorySummary() {
  return db
    .prepare(
      `SELECT owner_name, equipment_type, equipment_model, horsepower, hourly_rate, location_zone
       FROM providers WHERE is_available = 1 ORDER BY hourly_rate ASC`
    )
    .all();
}

/**
 * Transcribe captured microphone audio using Groq Whisper (whisper-large-v3-turbo).
 * Auto-detects English, Hindi, Telugu, Tamil, and rural code-switched speech.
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
 * Primary AI Brain:
 * Understands English, Hindi, Telugu, and Tamil speech (including follow-ups like "6 hours"),
 * checks live sellers & prices, and generates warm, tailored spoken replies.
 */
async function extractBookingIntent(
  transcript,
  previousContext = null,
  { language = 'en', autoLocation = null } = {}
) {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const inventory = getLiveInventorySummary();

  const langLabel =
    language === 'hi'
      ? 'Hindi (Devanagari, warm & respectful)'
      : language === 'te'
      ? 'Telugu (warm & respectful)'
      : language === 'ta'
      ? 'Tamil (warm & respectful)'
      : 'Simple warm Indian English';

  const buildSystemPrompt = () => `You are KrishiVoice, speaking warmly and respectfully to an Indian farmer.
Keep sentences short, natural, and clear — no technical jargon!
Understand English, Hindi, Hinglish, Telugu, and Tamil speech seamlessly (including native scripts or transliteration).

Live available machinery in database (sorted cheapest first):
${JSON.stringify(inventory)}

Auto-detected farmer GPS city (use automatically if farmer did not mention another city): ${autoLocation || 'null'}
Previous conversation context so far: ${JSON.stringify(previousContext || {})}
Preferred spoken language: ${langLabel}

Classify intent into one of:
- "book_equipment": whenever the farmer says they want, need, or are asking for a machine, OR is replying with duration/hours/minutes/location/timing to a follow-up question (e.g., "6 hours", "for 6 hours", "tomorrow", "Chennai")
- "browse_equipment": ONLY when farmer explicitly asks to list/show all available machines without wanting to book one
- "check_bookings": farmer asks about their existing booking or owner ETA
- "check_price": farmer asks about rental rates
- "check_weather": farmer asks about weather/rain/ploughing conditions
- "cancel_booking": farmer wants to cancel a booking
- "unknown": completely unintelligible gibberish

Extract & merge with previous context:
- equipment_type: string or null ("culti"/"cilti" -> "cultivator", "traktor"/"ట్రాక్టర్"/"டிராக்டர்" -> "tractor", "harwester" -> "harvester")
- specification: string or null — any implement, attachment, HP, or job detail mentioned
- location: capitalized city/village name or null. CRITICAL: If previousContext.location is null and the farmer replied with a city/town/village name, ALWAYS extract it as location. Also use autoLocation if available and none spoken.
- acres: number or null
- crop: string or null (normalize STT mishearings like "meat" in "2 acres meat" -> "wheat")
- duration_minutes: integer or null (convert hours to minutes: "6 hours" / "6 ghante" / "6 gantalu" / "6 mani neram" -> 360; "45 minutes" -> 45)
- duration_hours: number or null (duration_minutes / 60)
- timeframe: string or null (only extract if farmer stated when: "today", "now", "tomorrow morning", "evening", etc.)
- ai_reply: First merge "Previous conversation context" with the new transcript. Write the EXACT natural 1-2 sentence spoken response in ${langLabel}:
  * ONLY if equipment_type is STILL null after merging with previousContext: warmly ask which machine they need.
  * ONLY if location is STILL null (and no autoLocation): warmly ask which city or village they are in.
  * If equipment_type and location are known, and timeframe is still null (and farmer has NOT just given duration in a follow-up): mention the cheapest matching seller + ₹/hr rate and ask how many hours/minutes and when they want it.
  * If equipment_type + location + timeframe are ALL known after merging (or duration was just given in follow-up): leave ai_reply as null.

Return ONLY strict JSON with keys:
intent, equipment_type, specification, location, acres, crop, duration_minutes, duration_hours, timeframe, ai_reply.`;

  if (groqKey && groqKey.trim()) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey.trim()}`
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-20b',
          temperature: 0.15,
          messages: [
            { role: 'system', content: buildSystemPrompt() },
            { role: 'user', content: `Farmer said: "${transcript}". Reply ONLY with raw valid json.` }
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
        parsed.duration_minutes ||
        localFallback.duration_minutes ||
        previousContext?.duration_minutes ||
        null;
      const hrs =
        parsed.duration_hours ||
        (mins ? Number((mins / 60).toFixed(2)) : previousContext?.duration_hours || null);
      const finalLocation =
        parsed.location || previousContext?.location || localFallback.location || autoLocation || null;
      const staleCityReply = !parsed.location && finalLocation;

      return {
        provider: 'groq_ai',
        intent: previousContext ? 'book_equipment' : parsed.intent || 'book_equipment',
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
        conversational_reply: staleCityReply ? null : parsed.ai_reply || null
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
            contents: [{ parts: [{ text: `${buildSystemPrompt()}\n\nFarmer said: "${transcript}"` }] }],
            generationConfig: {
              temperature: 0.2,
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
        parsed.duration_minutes ||
        localFallback.duration_minutes ||
        previousContext?.duration_minutes ||
        null;
      const hrs =
        parsed.duration_hours ||
        (mins ? Number((mins / 60).toFixed(2)) : previousContext?.duration_hours || null);

      return {
        provider: 'gemini_flash',
        intent: previousContext ? 'book_equipment' : parsed.intent || 'book_equipment',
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
