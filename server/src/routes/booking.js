const express = require('express');
const router = express.Router();
const { processWithWisprFlow } = require('../services/wisprFlow');
const {
  findProvider,
  analyzeBestDeal,
  getAllProviders,
  findProviderByPhone,
  findProviderById,
  addProvider,
  getAvailableLocationsForEquipment,
  createBooking,
  getBookingById,
  getRecentBookings,
  getPartnerRequests,
  updateBookingStatus,
  cancelBooking
} = require('../services/matcher');

const FOLLOW_UP_PROMPTS = {
  equipment_type: {
    en: 'Sure, which machine do you need? For example, a tractor, harvester, or cultivator.',
    hi: 'हाँ भाई, बताइए कौन सी मशीन चाहिए? जैसे ट्रैक्टर, हार्वेस्टर, या कल्टीवेटर?',
    te: 'మీకు ఏ యంత్రం కావాలో చెప్పండి? ట్రాక్టర్, హార్వెస్టర్ లేదా కల్టివేటర్?',
    ta: 'வணக்கம், உங்களுக்கு எந்த இயந்திரம் தேவை? டிராக்டர், அறுவடை இயந்திரம் அல்லது உழவு இயந்திரம்?'
  },
  location: {
    en: 'Sure, I am booking that for you. Which city or village do you need it in?',
    hi: 'हाँ भाई, मैं बुक कर रहा हूँ — बस अपने शहर या गाँव का नाम बता दीजिए?',
    te: 'అలాగే బుక్ చేస్తున్నాను, మీ నగరం లేదా గ్రామం పేరు చెప్పండి?',
    ta: 'சரி, உங்கள் ஊர் அல்லது கிராமத்தின் பெயரைச் சொல்லுங்கள்?'
  },
  timeframe: {
    en: 'Got it. When do you need it — today, tomorrow morning, or another time?',
    hi: 'ठीक है भाई, आपको यह कब चाहिए — आज, कल सुबह या किसी और समय?',
    te: 'సరే, మీకు ఇది ఎప్పుడు కావాలి — ఈ రోజు లేదా రేపు ఉదయం?',
    ta: 'சரி, இது உங்களுக்கு எப்போது மற்றும் எத்தனை மணி நேரம் தேவை?'
  }
};

const UNKNOWN_PROMPTS = {
  en: 'I did not catch that clearly. Tell me what machine you need and your city — for example, tractor tomorrow morning in Pune.',
  hi: 'माफ़ कीजिए भाई, ठीक से समझ नहीं आया। बस बोलिए जैसे: "मुझे 2 एकड़ के लिए पुणे में कल सुबह ट्रैक्टर चाहिए"।',
  te: 'క్షమించండి, సరిగ్గా అర్థం కాలేదు. "రేపు ఉదయం హైదరాబాద్ లో ట్రాక్టర్ కావాలి" అని చెప్పండి.',
  ta: 'மன்னிக்கவும், சரியாகப் புரியவில்லை. "நாளை காலை சென்னையில் டிராக்டர் வேண்டும்" என்று சொல்லுங்கள்.'
};

function buildConfirmedTts(record, language, estimatedCost, acres) {
  const mins = record.duration_minutes;
  const spec = record.specification ? ` (${record.specification})` : '';
  const durationEn = mins ? ` for ${mins} minutes` : '';
  const durationHi = mins ? ` ${mins} मिनट के लिए` : '';
  const durationTe = mins ? ` ${mins} నిమిషాల కోసం` : '';
  const durationTa = mins ? ` ${mins} நிமிடங்களுக்கு` : '';

  const costTextEn = estimatedCost ? ` Estimated cost is ${estimatedCost} rupees.` : '';
  const costTextHi = estimatedCost ? ` अनुमानित खर्च ${estimatedCost} रुपये होगा।` : '';
  const costTextTe = estimatedCost ? ` అంచనా ఖర్చు ${estimatedCost} రూపాయలు.` : '';
  const costTextTa = estimatedCost ? ` மதிப்பிடப்பட்ட கட்டணம் ${estimatedCost} ரூபாய்.` : '';

  if (language === 'hi') {
    return `नमस्ते जी, आपका ${record.equipment_type}${spec} ${record.location} में ${record.timeframe}${durationHi} के लिए बुक हो गया है! रिक्वेस्ट ${record.owner_name} को भेज दी गई है।${costTextHi} वे जल्द ही आपसे संपर्क करेंगे।`;
  }
  if (language === 'te') {
    return `నమస్తే అండి, మీ ${record.equipment_type}${spec} ${record.location} లో ${record.timeframe}${durationTe} కోసం బుక్ చేయబడింది! అభ్యర్థన ${record.owner_name} గారికి పంపబడింది.${costTextTe} వారు త్వరలో మీకు కాల్ చేస్తారు.`;
  }
  if (language === 'ta') {
    return `வணக்கம், உங்கள் ${record.equipment_type}${spec} ${record.location} நகரத்தில் ${record.timeframe}${durationTa} முன்பதிவு செய்யப்பட்டது! ${record.owner_name} விரைவில் உங்களை அழைப்பார்.${costTextTa}`;
  }
  return `Confirmed! Your ${record.equipment_type}${spec} is booked for ${record.timeframe}${durationEn} in ${record.location} with ${record.owner_name}.${costTextEn} They will call you shortly.`;
}

async function fetchLiveWeather(cityName = null) {
  let lat = 18.5204; // Default: Pune, India
  let lon = 73.8567;
  let resolvedLocation = cityName ? cityName : 'Local Field Weather';

  try {
    if (cityName && cityName.trim()) {
      const geoResp = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName.trim())}&count=1&language=en&format=json`
      );
      if (geoResp.ok) {
        const geoData = await geoResp.json();
        const place = geoData?.results?.[0];
        if (place) {
          lat = place.latitude;
          lon = place.longitude;
          resolvedLocation = place.name;
        }
      }
    }
  } catch {
    // Use fallback coordinates
  }

  let weather = {
    location: resolvedLocation,
    temp_c: 29,
    condition: 'Clear & Sunny',
    humidity: '54%',
    wind: '11 km/h',
    recommendation: 'Ideal soil moisture and dry weather for tractor ploughing and harvesting.'
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (resp.ok) {
      const data = await resp.json();
      const cur = data?.current;
      if (cur) {
        const isRainy = cur.weather_code >= 51;
        weather = {
          location: resolvedLocation,
          temp_c: Math.round(cur.temperature_2m),
          condition: isRainy ? 'Light Rain / Humid' : 'Clear & Sunny',
          humidity: `${cur.relative_humidity_2m}%`,
          wind: `${Math.round(cur.wind_speed_10m)} km/h`,
          recommendation: isRainy
            ? 'Rain expected — consider covered harvesting or reschedule tilling.'
            : 'Ideal dry conditions for tractor ploughing and harvesting.'
        };
      }
    }
  } catch {
    // Graceful offline fallback
  }
  return weather;
}

/**
 * Dedicated Wispr Flow / Speech-to-Intent endpoint
 */
router.post('/wispr-flow', async (req, res) => {
  try {
    const { audioPayload, transcript, context, language = 'en', autoLocation = null } = req.body || {};
    const result = await processWithWisprFlow({
      audioPayload,
      transcript,
      context,
      language,
      autoLocation
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('Error in POST /api/wispr-flow:', err);
    return res.status(500).json({ error: 'Voice intent processing failed' });
  }
});

/**
 * Farmer Voice Booking (Zero Signup Required)
 */
router.post('/booking', async (req, res) => {
  try {
    const {
      transcript,
      audioPayload,
      context,
      language = 'en',
      autoLocation = null,
      history = []
    } = req.body || {};

    if ((!transcript || typeof transcript !== 'string' || !transcript.trim()) && !audioPayload) {
      return res.status(400).json({
        status: 'error',
        message: 'No voice transcript received. Please hold the button and speak clearly.',
        tts_message: 'I did not hear anything. Please press and hold the button and speak again.'
      });
    }

    const analysis = await processWithWisprFlow({
      audioPayload,
      transcript,
      context,
      language,
      autoLocation,
      history
    });
    const promptLang = ['hi', 'te', 'ta'].includes(language) ? language : 'en';

    // 1. Weather query
    if (analysis.intent === 'check_weather') {
      const weather = await fetchLiveWeather(analysis.location || autoLocation);
      const tts =
        promptLang === 'hi'
          ? `अभी तापमान ${weather.temp_c} डिग्री है और मौसम ${weather.condition} है। ${weather.recommendation}`
          : promptLang === 'te'
          ? `ప్రస్తుతం ఉష్ణోగ్రత ${weather.temp_c} డిగ్రీలు మరియు వాతావరణం ${weather.condition} గా ఉంది.`
          : `Current weather is ${weather.temp_c} degrees Celsius and ${weather.condition}. ${weather.recommendation}`;

      return res.status(200).json({
        status: 'info',
        intent: 'check_weather',
        engine: analysis.provider,
        weather,
        tts_message: tts
      });
    }

    // 2. Price check query
    if (analysis.intent === 'check_price') {
      const providers = getAllProviders({ equipment_type: analysis.equipment_type || 'all' });
      if (providers.length === 0) {
        return res.status(200).json({
          status: 'info',
          intent: 'check_price',
          engine: analysis.provider,
          tts_message: 'No equipment rates found right now. Try asking for tractor or harvester rates.'
        });
      }
      const rates = providers.map((p) => p.hourly_rate);
      const minRate = Math.min(...rates);
      const maxRate = Math.max(...rates);
      const label = analysis.equipment_type || 'farm equipment';
      const tts =
        promptLang === 'hi'
          ? `${label} का किराया ₹${minRate} से ₹${maxRate} प्रति घंटे के बीच है।`
          : promptLang === 'te'
          ? `${label} అద్దె గంటకు ₹${minRate} నుండి ₹${maxRate} వరకు ఉంది.`
          : `${label} rentals start from ${minRate} rupees to ${maxRate} rupees per hour across nearby villages.`;

      return res.status(200).json({
        status: 'info',
        intent: 'check_price',
        engine: analysis.provider,
        providers: providers.slice(0, 3),
        tts_message: tts
      });
    }

    // 3. Cancel booking query
    if (analysis.intent === 'cancel_booking') {
      const recent = getRecentBookings(10);
      const activeBooking = recent.find((b) => b.status === 'confirmed' || b.status === 'accepted');
      if (!activeBooking) {
        return res.status(200).json({
          status: 'info',
          intent: 'cancel_booking',
          engine: analysis.provider,
          tts_message: 'You have no active bookings to cancel right now.'
        });
      }
      cancelBooking(activeBooking.id);
      const tts =
        promptLang === 'hi'
          ? `आपकी ${activeBooking.location} की ${activeBooking.equipment_type} बुकिंग रद्द कर दी गई है।`
          : `Your ${activeBooking.equipment_type} booking for ${activeBooking.location} has been cancelled.`;

      return res.status(200).json({
        status: 'info',
        intent: 'cancel_booking',
        engine: analysis.provider,
        cancelled_id: activeBooking.id,
        tts_message: tts
      });
    }

    // 3b. Browse equipment by voice
    if (analysis.intent === 'browse_equipment') {
      const providers = getAllProviders({ equipment_type: analysis.equipment_type || 'all' });
      const top = providers.slice(0, 3);
      const summary = top
        .map((p) => `${p.equipment_model} by ${p.owner_name} at ${p.hourly_rate} rupees per hour`)
        .join(', ');
      const tts =
        providers.length === 0
          ? 'No machines are listed right now.'
          : promptLang === 'hi'
          ? `नज़दीक में ${providers.length} मशीनें उपलब्ध हैं: ${summary}।`
          : `Here are ${providers.length} available machines nearby: ${summary}.`;

      return res.status(200).json({
        status: 'info',
        intent: 'browse_equipment',
        ui_action: 'open_equipment',
        engine: analysis.provider,
        transcript: analysis.raw_transcript,
        tts_message: tts
      });
    }

    // 3c. Check my bookings / status by voice
    if (analysis.intent === 'check_bookings') {
      const recent = getRecentBookings(5);
      const latest = recent[0];
      const tts = !latest
        ? 'You do not have any bookings yet. Tap the mic to book a tractor.'
        : latest.status === 'accepted'
        ? `Your ${latest.equipment_type} booking in ${latest.location} was accepted by ${latest.owner_name}. Arriving in ${latest.eta_minutes || 15} minutes.`
        : `Your latest ${latest.equipment_type} booking in ${latest.location} is ${latest.status} with ${latest.owner_name}.`;

      return res.status(200).json({
        status: 'info',
        intent: 'check_bookings',
        ui_action: 'open_bookings',
        engine: analysis.provider,
        transcript: analysis.raw_transcript,
        tts_message: tts
      });
    }

    // 3d. General Conversational AI Reply (responds to EVERY word dynamically!)
    if (analysis.intent === 'general_chat' && analysis.conversational_reply) {
      return res.status(200).json({
        status: 'info',
        intent: 'general_chat',
        engine: analysis.provider,
        transcript: analysis.raw_transcript,
        extracted: context || null,
        tts_message: analysis.conversational_reply
      });
    }

    // 4. Unknown / gibberish (or Brave without GROQ_API_KEY)
    if (analysis.intent === 'unknown') {
      const noSttInZeroKeyMode =
        (!transcript || !transcript.trim()) &&
        audioPayload &&
        !process.env.GROQ_API_KEY &&
        !process.env.WISPR_FLOW_API_KEY;

      const msg = noSttInZeroKeyMode
        ? 'Audio was recorded, but live transcription requires Chrome/Edge or a GROQ_API_KEY in server/.env. You can also type or tap a demo prompt below.'
        : analysis.conversational_reply || UNKNOWN_PROMPTS[promptLang];

      return res.status(200).json({
        status: 'incomplete',
        intent: 'unknown',
        auto_listen: !noSttInZeroKeyMode,
        engine: analysis.provider,
        transcript: analysis.raw_transcript,
        missing: ['equipment_type'],
        extracted: {
          equipment_type: analysis.equipment_type,
          timeframe: analysis.timeframe,
          location: analysis.location,
          acres: analysis.acres
        },
        tts_message: msg
      });
    }

    // 5. Booking flow — Check equipment & location first, then analyze sellers & ask AI-tailored requirements
    if (!analysis.equipment_type || !analysis.location) {
      const firstMissing = !analysis.equipment_type ? 'equipment_type' : 'location';
      const missing = [];
      if (!analysis.equipment_type) missing.push('equipment_type');
      if (!analysis.location) missing.push('location');
      if (!analysis.timeframe) missing.push('timeframe');

      return res.status(200).json({
        status: 'incomplete',
        intent: 'book_equipment',
        auto_listen: true,
        engine: analysis.provider,
        transcript: analysis.raw_transcript,
        missing,
        extracted: {
          equipment_type: analysis.equipment_type,
          specification: analysis.specification || null,
          timeframe: analysis.timeframe,
          location: analysis.location,
          acres: analysis.acres,
          crop: analysis.crop,
          duration_hours: analysis.duration_hours,
          duration_minutes: analysis.duration_minutes
        },
        tts_message: analysis.conversational_reply || FOLLOW_UP_PROMPTS[firstMissing][promptLang]
      });
    }

    // Analyze all compatible sellers to find the cheapest vehicle + prescribed duration for area/minutes
    const deal = analyzeBestDeal({
      equipmentType: analysis.equipment_type,
      location: analysis.location,
      acres: analysis.acres,
      crop: analysis.crop,
      customHours: analysis.duration_hours,
      customMinutes: analysis.duration_minutes
    });

    if (!deal) {
      const availableZones = getAvailableLocationsForEquipment(analysis.equipment_type);
      const zoneHint =
        availableZones.length > 0
          ? ` We currently have ${analysis.equipment_type}s available in ${availableZones.join(', ')}.`
          : '';

      return res.status(200).json({
        status: 'no_provider',
        engine: analysis.provider,
        extracted: analysis,
        available_zones: availableZones,
        tts_message: `Sorry, no ${analysis.equipment_type} is available right now.${zoneHint}`
      });
    }

    // If farmer is replying to a follow-up and gave duration (hours/minutes) or specification,
    // default timeframe to "today" so they aren't stuck in a loop asking "when" again!
    let autoDefaultedTime = false;
    if (
      !analysis.timeframe &&
      context &&
      (analysis.duration_minutes || analysis.duration_hours || analysis.specification)
    ) {
      analysis.timeframe = 'today';
      autoDefaultedTime = true;
    }

    // If timeframe is not yet stated, let the AI speak its tailored follow-up (asking minutes/hours, spec, and timing)
    if (!analysis.timeframe) {
      const { cheapest, sellers_analyzed, prescribed_hours, prescribed_minutes, estimated_cost } = deal;
      const areaLabel = analysis.acres
        ? `${analysis.acres} acre${analysis.acres > 1 ? 's' : ''}${analysis.crop ? ` ${analysis.crop}` : ''}`
        : 'your field';

      const fallbackProposalTts =
        promptLang === 'hi'
          ? `नमस्ते जी, ${analysis.location} में ${cheapest.owner_name} का ${cheapest.equipment_type} ₹${cheapest.hourly_rate} प्रति घंटे में उपलब्ध है। बताइए आपको यह कब और कितने मिनट या घंटे के लिए चाहिए?`
          : promptLang === 'te'
          ? `నమస్తే అండి, ${analysis.location} లో ${cheapest.owner_name} గారి ${cheapest.equipment_type} గంటకు ₹${cheapest.hourly_rate} కి ఉంది. మీకు ఇది ఎప్పుడు మరియు ఎన్ని నిమిషాలు లేదా గంటలు కావాలి?`
          : promptLang === 'ta'
          ? `வணக்கம், ${analysis.location} நகரத்தில் ${cheapest.owner_name} அவர்களின் ${cheapest.equipment_type} மணிக்கு ₹${cheapest.hourly_rate} கட்டணத்தில் உள்ளது. இது உங்களுக்கு எப்போது மற்றும் எத்தனை மணி நேரம் தேவை?`
          : `I found ${cheapest.equipment_model} from ${cheapest.owner_name} at ₹${cheapest.hourly_rate} per hour for ${areaLabel}. When do you need it, and for how many minutes or hours?`;

      return res.status(200).json({
        status: 'incomplete',
        intent: 'book_equipment',
        auto_listen: true,
        engine: analysis.provider,
        transcript: analysis.raw_transcript,
        missing: ['timeframe'],
        extracted: {
          equipment_type: analysis.equipment_type,
          specification: analysis.specification || null,
          timeframe: null,
          location: analysis.location,
          acres: analysis.acres,
          crop: analysis.crop,
          duration_hours: analysis.duration_hours,
          duration_minutes: analysis.duration_minutes
        },
        deal_analysis: {
          owner_name: cheapest.owner_name,
          equipment_model: cheapest.equipment_model,
          hourly_rate: cheapest.hourly_rate,
          sellers_analyzed,
          prescribed_hours,
          prescribed_minutes,
          estimated_cost
        },
        tts_message: analysis.conversational_reply || fallbackProposalTts
      });
    }

    const provider = deal.cheapest;
    const estimatedCost = deal.estimated_cost;

    const record = createBooking({
      equipment_type: analysis.equipment_type,
      timeframe: analysis.timeframe,
      location: analysis.location,
      acres: analysis.acres || null,
      duration_minutes: deal.prescribed_minutes,
      specification: analysis.specification || null,
      estimated_cost: estimatedCost,
      provider_id: provider.id
    });

    const ttsMessage = autoDefaultedTime
      ? buildConfirmedTts(record, language, estimatedCost, analysis.acres)
      : analysis.conversational_reply ||
        buildConfirmedTts(record, language, estimatedCost, analysis.acres);

    return res.status(200).json({
      status: 'confirmed',
      engine: analysis.provider,
      booking: {
        id: record.id,
        equipment_type: record.equipment_type,
        equipment_model: record.equipment_model,
        hourly_rate: record.hourly_rate,
        acres: record.acres,
        duration_minutes: record.duration_minutes,
        specification: record.specification,
        estimated_cost: record.estimated_cost,
        eta_minutes: record.eta_minutes,
        status: record.status,
        timeframe: record.timeframe,
        location: record.location,
        provider: {
          id: record.matched_provider_id,
          owner_name: record.owner_name,
          phone_number: record.phone_number
        },
        created_at: record.created_at
      },
      tts_message: ttsMessage
    });
  } catch (err) {
    console.error('Error in POST /api/booking:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Internal server error while processing booking.',
      tts_message: 'Sorry, something went wrong on our server. Please try again.'
    });
  }
});

router.get('/bookings', (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 15, 50);
    const bookings = getRecentBookings(limit);
    return res.status(200).json({ bookings });
  } catch (err) {
    console.error('Error in GET /api/bookings:', err);
    return res.status(500).json({ error: 'Failed to fetch recent bookings' });
  }
});

router.get('/bookings/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const booking = getBookingById(id);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    return res.status(200).json({ booking });
  } catch (err) {
    console.error('Error in GET /api/bookings/:id:', err);
    return res.status(500).json({ error: 'Failed to fetch booking' });
  }
});

router.patch('/bookings/:id/cancel', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const updated = cancelBooking(id);
    if (!updated) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    return res.status(200).json({ status: 'cancelled', id });
  } catch (err) {
    console.error('Error cancelling booking:', err);
    return res.status(500).json({ error: 'Failed to cancel booking' });
  }
});

router.patch('/bookings/:id/status', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { status, eta_minutes } = req.body || {};
    const updated = updateBookingStatus(
      id,
      status,
      eta_minutes !== undefined ? parseInt(eta_minutes, 10) : null
    );
    if (!updated) {
      return res.status(400).json({ error: 'Invalid booking ID or status' });
    }
    return res.status(200).json({ booking: updated });
  } catch (err) {
    console.error('Error updating booking status:', err);
    return res.status(500).json({ error: 'Failed to update booking status' });
  }
});

/**
 * Equipment Partner Auth (Sign In by phone OR instant Sign Up)
 */
router.post('/partners/auth', (req, res) => {
  try {
    const {
      phone_number,
      owner_name,
      equipment_type,
      equipment_model,
      horsepower,
      hourly_rate,
      location_zone
    } = req.body || {};

    if (!phone_number || !phone_number.trim()) {
      return res.status(400).json({ error: 'Phone number is required.' });
    }

    const existing = findProviderByPhone(phone_number.trim());
    if (existing) {
      return res.status(200).json({ partner: existing, is_new: false });
    }

    if (!owner_name || !equipment_type || !location_zone) {
      return res.status(404).json({
        error: 'Account not found. Please fill in your Name, Equipment Type, and Village to register.',
        needs_registration: true
      });
    }

    const created = addProvider({
      owner_name,
      equipment_type,
      equipment_model,
      horsepower,
      hourly_rate,
      location_zone,
      phone_number
    });

    return res.status(201).json({ partner: created, is_new: true });
  } catch (err) {
    console.error('Error in partner auth:', err);
    return res.status(500).json({ error: 'Partner authentication failed' });
  }
});

router.get('/partners/:id/requests', (req, res) => {
  try {
    const partnerId = parseInt(req.params.id, 10);
    const partner = findProviderById(partnerId);
    if (!partner) {
      return res.status(404).json({ error: 'Partner not found' });
    }
    const requests = getPartnerRequests(partnerId);
    return res.status(200).json({ partner, requests });
  } catch (err) {
    console.error('Error fetching partner requests:', err);
    return res.status(500).json({ error: 'Failed to fetch partner requests' });
  }
});

router.get('/providers', (req, res) => {
  try {
    const { equipment_type, location } = req.query;
    const providers = getAllProviders({ equipment_type, location });
    return res.status(200).json({ providers });
  } catch (err) {
    console.error('Error fetching providers:', err);
    return res.status(500).json({ error: 'Failed to fetch providers' });
  }
});

router.post('/providers', (req, res) => {
  try {
    const {
      owner_name,
      equipment_type,
      equipment_model,
      horsepower,
      hourly_rate,
      location_zone,
      phone_number
    } = req.body || {};
    if (!owner_name || !equipment_type || !location_zone || !phone_number) {
      return res.status(400).json({ error: 'Owner name, equipment type, village, and phone number are required.' });
    }
    const created = addProvider({
      owner_name,
      equipment_type,
      equipment_model,
      horsepower,
      hourly_rate,
      location_zone,
      phone_number
    });
    return res.status(201).json({ provider: created });
  } catch (err) {
    console.error('Error adding provider:', err);
    return res.status(500).json({ error: 'Failed to register equipment' });
  }
});

router.get('/advisory', async (req, res) => {
  const weather = await fetchLiveWeather(req.query.city || null);
  res.status(200).json({
    weather,
    mandi_rates: [
      { crop: 'Paddy (Sona Masuri)', price: '₹2,320 / qtl', trend: '+4%' },
      { crop: 'Cotton (Long Staple)', price: '₹7,150 / qtl', trend: '+2%' },
      { crop: 'Red Chilli (Teja)', price: '₹18,400 / qtl', trend: '+6%' }
    ]
  });
});

module.exports = router;
