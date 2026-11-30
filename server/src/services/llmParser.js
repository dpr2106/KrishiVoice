const { analyzeTranscript } = require('./nluEngine');
const db = require('../db/database');

function getLiveInventorySummary() {
  const rows = db
    .prepare(
      `SELECT owner_name, equipment_type, equipment_model, horsepower, hourly_rate, location_zone
       FROM providers WHERE is_available = 1 ORDER BY hourly_rate ASC`
    )
    .all();
  return rows;
}

/**
 * Transcribe captured microphone audio (audio/webm base64) using Groq Whisper
 * (whisper-large-v3-turbo) for superior accuracy on Hindi, Telugu, and rural accents.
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
      'Indian farmer speaking Hindi, Telugu, or English about tractor, cultivator, harvester, trolley, hours, minutes, acres, wheat, paddy.'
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
    // Filter out common Whisper silence hallucinations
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
 * Understands any messy speech from an elderly farmer, checks live sellers & prices,
 * and dynamically generates warm, tailored follow-up questions asking ONLY the
 * specific requirements needed (minutes/hours, attachments/specs, timing, or city).
 */
async function extractBookingIntent(
  transcript,
  previousContext = null,
  { language = 'en', autoLocation = null } = {}
) {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const inventory = getLiveInventorySummary();

  const buildSystemPrompt = () => `You are KrishiVoice, speaking warmly and respectfully like a helpful grandson to a 70-year-old Indian farmer.
Keep sentences short, natural, respectful ("Namaste ji" / "Dada" / "Anna"), and crystal clear — no technical jargon!

Live available machinery in database (sorted cheapest first):
${JSON.stringify(inventory)}

Auto-detected farmer GPS city (use automatically if farmer did not mention another city): ${autoLocation || 'null'}
Previous conversation context so far: ${JSON.stringify(previousContext || {})}
Preferred spoken language: ${language === 'hi' ? 'Hindi (Devanagari, warm & respectful)' : language === 'te' ? 'Telugu (warm & respectful)' : 'Simple warm Indian English'}

Classify intent into one of:
- "book_equipment": whenever the farmer says they want, need, or are asking for a machine (even simply "I want a tractor", "tractor chahiye", or answering your follow-up question)
- "browse_equipment": ONLY when farmer explicitly asks to list/show all available machines without wanting to book one (e.g. "show all tractors", "what machines are available")
- "check_bookings": farmer asks about their existing booking or owner ETA
- "check_price": farmer asks about rental rates
- "check_weather": farmer asks about weather/rain/ploughing conditions
- "cancel_booking": farmer wants to cancel a booking
- "unknown": completely unintelligible gibberish

Extract & merge with previous context:
- equipment_type: string or null ("culti"/"cilti" -> "cultivator", "traktor" -> "tractor", "harwester" -> "harvester")
- specification: string or null — any implement, attachment, HP, or job detail mentioned (e.g. "with trolley", "rotavator", "45 HP", "paddy ploughing", "wet field")
- location: capitalized city/village name or null. CRITICAL: If previousContext.location is null and the farmer just replied with a city, town, village, or locality name (even an unfamiliar Indian town like "Pothen", "Kukatpally", "Bhimavaram"), ALWAYS extract it as location! Also automatically use autoLocation if available and none spoken.
- acres: number or null
- crop: string or null (normalize STT mishearings like "meat" in "2 acres meat" -> "wheat")
- duration_minutes: integer or null (e.g. "30 minutes" -> 30, "1.5 hours" -> 90, "2 hours" -> 120)
- duration_hours: number or null (duration_minutes / 60)
- timeframe: string or null (only extract if farmer stated when: "today", "now", "tomorrow morning", "evening", etc.)
- ai_reply: First merge "Previous conversation context" with the new transcript. Write the EXACT natural 1-2 sentence spoken response in ${language}:
  * ONLY if equipment_type is STILL null after merging with previousContext: warmly ask which machine they need.
  * ONLY if location is STILL null (and no autoLocation): warmly ask which city or village they are in.
  * If equipment_type and location are known, and timeframe OR duration/specification isn't clear yet:
    Look up the cheapest matching seller in the live database above! Mention the owner's name, machine, and ₹/hr rate (and if acres is known, estimate the time & cost). Then ask ONLY the natural follow-up requirements tailored to what they asked — e.g., for how many minutes/hours they need it, any attachment/specification (like trolley/rotavator for tractor), and when they want it!
  * If equipment_type + location + timeframe are ALL known after merging: leave ai_reply as null (the server will read the exact confirmed receipt).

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
          temperature: 0.2,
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
      const mins = parsed.duration_minutes || previousContext?.duration_minutes || localFallback.duration_minutes || null;
      const hrs = parsed.duration_hours || (mins ? Number((mins / 60).toFixed(2)) : previousContext?.duration_hours || null);

      const finalLocation =
        parsed.location || previousContext?.location || localFallback.location || autoLocation || null;
      const staleCityReply = !parsed.location && finalLocation;

      return {
        provider: 'groq_ai',
        intent: previousContext ? 'book_equipment' : parsed.intent || 'book_equipment',
        confidence: 0.96,
        equipment_type: parsed.equipment_type || previousContext?.equipment_type || localFallback.equipment_type || null,
        specification: parsed.specification || previousContext?.specification || null,
        timeframe: parsed.timeframe || previousContext?.timeframe || localFallback.timeframe || null,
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
      const mins = parsed.duration_minutes || previousContext?.duration_minutes || null;
      const hrs = parsed.duration_hours || (mins ? Number((mins / 60).toFixed(2)) : previousContext?.duration_hours || null);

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

  // Zero-Key Local Dynamic DB-Driven NLU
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
