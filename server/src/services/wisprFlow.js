const { extractBookingIntent, transcribeAudioWithGroq } = require('./llmParser');

/**
 * Wispr Flow & Speech-to-Intent Pipeline
 *
 * Accepts captured audio payload (with base64 audio) and/or voice transcript.
 * When GROQ_API_KEY is set and audio is provided, uses Groq Whisper
 * (whisper-large-v3-turbo) for crystal-clear Hindi/Telugu/accent transcription,
 * then extracts structured intent + natural human reply via Llama 3.3.
 */
async function processWithWisprFlow({
  audioPayload = null,
  transcript = '',
  context = null,
  language = 'en',
  autoLocation = null,
  history = []
}) {
  const wisprApiKey = process.env.WISPR_FLOW_API_KEY;
  const wisprEndpoint = process.env.WISPR_FLOW_ENDPOINT || 'https://api.wisprflow.ai/v1/speech-to-intent';

  if (wisprApiKey && wisprApiKey.trim()) {
    try {
      const response = await fetch(wisprEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${wisprApiKey.trim()}`
        },
        body: JSON.stringify({
          audio: audioPayload,
          transcript_hint: transcript,
          language,
          auto_location: autoLocation,
          schema: {
            equipment_type: 'string|null',
            timeframe: 'string|null',
            location: 'string|null',
            acres: 'number|null'
          }
        })
      });

      if (!response.ok) {
        throw new Error(`Wispr Flow API returned status ${response.status}`);
      }

      const data = await response.json();
      return {
        provider: 'wispr_flow_api',
        intent: data.intent || 'book_equipment',
        confidence: data.confidence || 0.95,
        equipment_type: data.equipment_type || context?.equipment_type || null,
        timeframe: data.timeframe || context?.timeframe || null,
        location: data.location || context?.location || autoLocation || null,
        acres: data.acres || context?.acres || null,
        conversational_reply: data.conversational_reply || null,
        raw_transcript: data.transcript || transcript
      };
    } catch (err) {
      console.warn('Wispr Flow API fallback:', err.message);
    }
  }

  // Use Groq Whisper when raw audio is captured (for heavy rural accents / non-Chrome browsers)
  let resolvedTranscript = (transcript || '').trim();
  if (audioPayload?.base64Data && process.env.GROQ_API_KEY) {
    const whisperText = await transcribeAudioWithGroq(audioPayload);
    if (whisperText) {
      resolvedTranscript = whisperText;
    }
  }

  const parsed = await extractBookingIntent(resolvedTranscript, context, {
    language,
    autoLocation,
    history
  });

  return {
    ...parsed,
    raw_transcript: resolvedTranscript
  };
}

module.exports = { processWithWisprFlow };
