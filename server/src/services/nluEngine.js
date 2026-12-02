const db = require('../db/database');

/**
 * Dynamic DB-Driven Multi-Intent NLU Engine for KrishiVoice
 *
 * - Works for ANY city, town, or village across India (zero hardcoded city restrictions).
 * - Dynamically reads all registered equipment types and cities from SQLite.
 * - Supports English, Hindi/Hinglish, Telugu code-switching, and accent typos.
 */

const INTENT_TRAINING_SAMPLES = {
  book_equipment: [
    'i need a tractor tomorrow morning in pune',
    'book a harvester today evening',
    'want cultivator for my field',
    'send a tiller to jaipur',
    'mujhe kal subah tractor chahiye',
    'repu udayam harvester kavali',
    'rent tractor for 2 acres',
    'need sprayer in village',
    'book machine for ploughing'
  ],
  check_price: [
    'how much does a tractor cost',
    'what is the hourly rate for harvester',
    'price of cultivator per hour',
    'tractor rent kitna hai',
    'rate kya hai',
    'cost estimate for 2 acres',
    'how much money for tiller',
    'harvester charges per hour',
    'tell me the rates'
  ],
  check_weather: [
    'how is the weather tomorrow',
    'will it rain today',
    'is it good time for ploughing',
    'mausam kaisa hai',
    'weather forecast for farming',
    'barish hogi kya',
    'temperature today',
    'can i harvest tomorrow morning'
  ],
  cancel_booking: [
    'cancel my booking',
    'cancel my last booking',
    'i want to cancel the tractor',
    'booking cancel karo',
    'cancel order',
    'do not need tractor anymore cancel it',
    'stop my booking'
  ],
  browse_equipment: [
    'show available tractors',
    'what machines are available',
    'show equipment catalog',
    'list nearby equipment',
    'kaun si machine hai',
    'show all tractors near me'
  ],
  check_bookings: [
    'show my bookings',
    'what is my booking status',
    'check my booking',
    'meri booking dikhao',
    'where is my tractor',
    'is my booking confirmed'
  ]
};

const TIMEFRAME_PATTERNS = [
  { value: 'tomorrow morning', regex: /\b(t[ou]m+or+ow\s+m[ou]rn+ing|kal\s+sub[ae]h?|repu\s+uday[ae]m|कल\s+सुबह|రేపు\s+ఉదయం)\b/i },
  { value: 'tomorrow afternoon', regex: /\b(t[ou]m+or+ow\s+afternoon|kal\s+dopah[ae]r|repu\s+madhyanam|कल\s+दोपहर)\b/i },
  { value: 'tomorrow evening', regex: /\b(t[ou]m+or+ow\s+ev[ei]n+ing|kal\s+shaa?m|repu\s+sayantram|कल\s+शाम|రేపు\s+సాయంత్రం)\b/i },
  { value: 'tomorrow', regex: /\b(t[ou]m+or+ow|tmrw|kal|repu|कल|రేపు)\b/i },
  { value: 'today morning', regex: /\b(today\s+m[ou]rn+ing|aaj\s+sub[ae]h?|ee\s*roju\s+uday[ae]m|आज\s+सुबह)\b/i },
  { value: 'today afternoon', regex: /\b(today\s+afternoon|aaj\s+dopah[ae]r|आज\s+दोपहर)\b/i },
  { value: 'today evening', regex: /\b(today\s+ev[ei]n+ing|aaj\s+shaa?m|tonight|ee\s*roju\s+sayantram|आज\s+शाम)\b/i },
  { value: 'today', regex: /\b(today|tday|aaj|abhi|now|immediately|ee\s*roju|आज|अभी|ఈ\s*రోజు)\b/i },
  { value: 'next monday', regex: /\b(next\s+monday|agla\s+somwar)\b/i },
  { value: 'next week', regex: /\b(next\s+week|agle\s+hafte)\b/i },
  { value: 'this weekend', regex: /\b(this\s+weekend|weekend)\b/i },
  { value: 'morning', regex: /\b(m[ou]rn+ing|mrng|sub[ae]h?|uday[ae]m|सुबह)\b/i },
  { value: 'evening', regex: /\b(ev[ei]n+ing|evng|shaa?m|sayantram|शाम)\b/i }
];

const PHONETIC_EQUIPMENT_ALIASES = {
  tractor: ['traktor', 'tracter', 'trackter', 'trector', 'traktar', 'ट्रैक्टर', 'ట్రాక్టర్', 'டிராக்டர்'],
  harvester: ['harwester', 'harvastar', 'combine', 'kambain', 'katai', 'हार्वेस्टर', 'కంబైన్', 'హార్వెస్టర్', 'அறுவடை'],
  cultivator: ['culti', 'cilti', 'cultivater', 'caltivator', 'kaltiwater', 'plough', 'plow', 'hal', 'कल्टीवेटर', 'కల్టివేటర్', 'உழவு'],
  tiller: ['tillur', 'tilar', 'rotavator', 'रोटावेटर', 'టిల్లర్'],
  sprayer: ['spray', 'spreyer', 'pump', 'स्प्रेयर', 'స్ప్రేయర్']
};

const CROP_PATTERN = /\b(paddy|rice|dhaan|wheat|meat|gehun|cotton|kapas|sugarcane|ganna|maize|corn|chilli|mirchi|soybean|groundnut|turmeric|haldi|వరి|పత్తి)\b/i;

const STOP_WORDS = new Set([
  'i', 'me', 'my', 'we', 'need', 'want', 'book', 'get', 'send', 'rent',
  'bhai', 'haan', 'mere', 'mujhe', 'chahiye', 'karo', 'kavali', 'repu', 'aaj', 'kal',
  'morning', 'evening', 'afternoon', 'night', 'today', 'tomorrow', 'next', 'monday', 'week',
  'weekend', 'field', 'plot', 'acre', 'acres', 'ekad', 'ekar', 'the', 'for', 'and', 'with',
  'tractor', 'harvester', 'cultivator', 'tiller', 'sprayer', 'drone', 'machine', 'please',
  'how', 'much', 'what', 'when', 'where', 'cost', 'rate', 'price', 'weather', 'cancel', 'booking',
  'subah', 'shaam', 'dopahar', 'udayam', 'sayantram', 'yes', 'no', 'ok', 'ki', 'ka', 'ke', 'ye',
  'hp', 'hai', 'mein', 'me', 'lo', 'in', 'near', 'at', 'from', 'to', 'this', 'that',
  'am', 'is', 'are', 'city', 'village', 'town', 'area', 'place', 'living', 'stay', 'live'
]);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function getLiveCatalogFromDb() {
  const rows = db
    .prepare('SELECT DISTINCT LOWER(equipment_type) AS equipment_type, LOWER(location_zone) AS location_zone FROM providers')
    .all();

  const equipmentSet = new Set();
  const locationSet = new Set();
  for (const r of rows) {
    if (r.equipment_type) equipmentSet.add(r.equipment_type);
    if (r.location_zone) locationSet.add(r.location_zone);
  }
  return {
    equipmentTypes: Array.from(equipmentSet),
    locations: Array.from(locationSet)
  };
}

function classifyIntent(tokens, extractedEquipment, extractedLocation) {
  const scores = {
    book_equipment: 0,
    check_price: 0,
    check_weather: 0,
    cancel_booking: 0,
    browse_equipment: 0,
    check_bookings: 0
  };

  for (const [intent, samples] of Object.entries(INTENT_TRAINING_SAMPLES)) {
    const vocab = new Set(samples.flatMap((s) => tokenize(s)));
    for (const token of tokens) {
      if (vocab.has(token)) {
        scores[intent] += 1;
      } else if (token.length >= 4) {
        for (const v of vocab) {
          if (v.length >= 4 && levenshtein(token, v) <= 1) {
            scores[intent] += 0.7;
            break;
          }
        }
      }
    }
  }

  if (extractedEquipment) scores.book_equipment += 0.8;
  if (extractedLocation) scores.book_equipment += 0.6;

  let bestIntent = 'unknown';
  let bestScore = 0;

  for (const [intent, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  }

  if (bestScore < 0.75) {
    return { intent: 'unknown', confidence: 0 };
  }

  return { intent: bestIntent, confidence: Number(Math.min(1, bestScore / 4).toFixed(2)) };
}

function matchDynamicEquipment(tokens, fullText, liveEquipmentTypes) {
  const candidates = new Map();
  for (const eq of liveEquipmentTypes) {
    candidates.set(eq, [eq, ...(PHONETIC_EQUIPMENT_ALIASES[eq] || [])]);
  }
  for (const [eq, aliases] of Object.entries(PHONETIC_EQUIPMENT_ALIASES)) {
    if (!candidates.has(eq)) {
      candidates.set(eq, [eq, ...aliases]);
    }
  }

  for (const [eq, terms] of candidates.entries()) {
    for (const term of terms) {
      if (fullText.includes(term)) return eq;
    }
  }

  for (const token of tokens) {
    if (token.length < 4) continue;
    for (const [eq, terms] of candidates.entries()) {
      for (const term of terms) {
        if (term.length < 4) continue;
        const maxDist = term.length >= 7 ? 2 : 1;
        if (levenshtein(token, term) <= maxDist) return eq;
      }
    }
  }
  return null;
}

/**
 * Universal location extractor:
 * 1. Matches any city/village currently in SQLite (exact or fuzzy).
 * 2. Matches English prepositions ("in Delhi", "near Nashik", "at Bhopal").
 * 3. Matches Hinglish/Telugu postpositions ("Pune mein", "Guntur lo").
 * 4. Matches any capitalized proper noun in the original transcript (not in STOP_WORDS).
 */
function matchDynamicLocation(originalText, tokens, fullText, liveLocations) {
  const compact = fullText.replace(/\s+/g, '');

  // 1. Live DB locations
  for (const loc of liveLocations) {
    if (fullText.includes(loc) || compact.includes(loc)) {
      return capitalize(loc);
    }
  }

  // 2. English prepositions: "in <City>", "near <City>", "at <City>", "from <City>"
  const enPrepMatch = originalText.match(/\b(?:in|near|at|from)\s+([a-zA-Z]{3,28})\b/i);
  if (enPrepMatch && enPrepMatch[1]) {
    const candidate = enPrepMatch[1].toLowerCase();
    if (!STOP_WORDS.has(candidate)) {
      return capitalize(candidate);
    }
  }

  // 3. Hinglish / Telugu postpositions: "<City> mein/me/lo"
  const postPrepMatch = originalText.match(/\b([a-zA-Z]{3,28})\s+(?:mein|me|lo)\b/i);
  if (postPrepMatch && postPrepMatch[1]) {
    const candidate = postPrepMatch[1].toLowerCase();
    if (!STOP_WORDS.has(candidate)) {
      return capitalize(candidate);
    }
  }

  // 4. Fuzzy match against live DB locations
  for (const token of tokens) {
    if (token.length < 4 || STOP_WORDS.has(token)) continue;
    for (const loc of liveLocations) {
      const maxDist = loc.length >= 8 ? 3 : 1;
      if (levenshtein(token, loc) <= maxDist) {
        return capitalize(loc);
      }
    }
  }

  // 5. Any capitalized word in the middle/end of sentence (e.g., "tractor tomorrow Delhi")
  const rawWords = originalText.replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);
  for (let i = 1; i < rawWords.length; i++) {
    const w = rawWords[i];
    if (/^[A-Z][a-z]{2,}$/.test(w) && !STOP_WORDS.has(w.toLowerCase())) {
      return capitalize(w);
    }
  }

  return null;
}

function extractAcres(text) {
  const match = text.match(/\b(\d+(?:\.\d+)?)\s*(?:-|\s)?(?:acre|acres|ekad|ekar|ac)\b/i);
  if (match && match[1]) {
    const val = parseFloat(match[1]);
    if (!Number.isNaN(val) && val > 0 && val <= 100) return val;
  }
  return null;
}

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, saat: 7, aath: 8,
  oka: 1, rendu: 2, moodu: 3, naalugu: 4, aidu: 5, aaru: 6, edu: 7, enimidi: 8,
  onru: 1, irandu: 2, moondru: 3, naangu: 4, aindhu: 5, aru: 6
};

function extractDurationHours(text) {
  const numMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(?:-|\s)?(?:hour|hours|hr|hrs|ghanta|ghante|gantalu|mani|mani\s*neram|घंटे|గంటలు|மணி)\b/i);
  if (numMatch && numMatch[1]) {
    const val = parseFloat(numMatch[1]);
    if (!Number.isNaN(val) && val > 0 && val <= 48) return val;
  }
  const wordMatch = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|ek|do|teen|char|paanch|chhe|saat|aath|oka|rendu|moodu|naalugu|aidu|aaru|onru|irandu|moondru|naangu|aindhu|aru)\s+(?:hour|hours|hr|hrs|ghanta|ghante|gantalu|mani|mani\s*neram|घंटे|గంటలు|மணி)\b/i);
  if (wordMatch && wordMatch[1]) {
    return NUMBER_WORDS[wordMatch[1].toLowerCase()] || null;
  }
  return null;
}

function extractDurationMinutes(text) {
  const match = text.match(/\b(\d+)\s*(?:-|\s)?(?:minute|minutes|min|mins|minit|nimishalu|nimisham|मिनट|నిమిషాలు|நிமிடம்)\b/i);
  if (match && match[1]) {
    const val = parseInt(match[1], 10);
    if (!Number.isNaN(val) && val > 0 && val <= 1440) return val;
  }
  return null;
}

function extractCrop(text) {
  const match = text.match(CROP_PATTERN);
  if (!match) return null;
  const raw = match[1].toLowerCase();
  return raw === 'meat' ? 'wheat' : raw;
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function analyzeTranscript(transcript, previousContext = null) {
  const base = {
    intent: 'unknown',
    confidence: 0,
    equipment_type: previousContext?.equipment_type || null,
    timeframe: previousContext?.timeframe || null,
    location: previousContext?.location || null,
    acres: previousContext?.acres || null,
    crop: previousContext?.crop || null,
    duration_hours: previousContext?.duration_hours || null,
    duration_minutes: previousContext?.duration_minutes || null,
    specification: previousContext?.specification || null
  };

  if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
    return base;
  }

  const text = transcript.trim();
  const lower = text.toLowerCase();
  const tokens = tokenize(text);
  const { equipmentTypes, locations } = getLiveCatalogFromDb();

  const eq = matchDynamicEquipment(tokens, lower, equipmentTypes);
  if (eq) base.equipment_type = eq;

  for (const item of TIMEFRAME_PATTERNS) {
    if (item.regex.test(text)) {
      base.timeframe = item.value;
      break;
    }
  }

  const loc = matchDynamicLocation(text, tokens, lower, locations);
  if (loc) base.location = loc;

  // Follow-up city reply when location was missing (handles "Pothen", "I am in Pothen", "My city is Pothen")
  if (!base.location && previousContext && previousContext.equipment_type && !previousContext.location && !eq && !base.timeframe) {
    if (tokens.length >= 1 && tokens.length <= 5) {
      const nonStop = tokens.filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
      if (nonStop.length > 0) {
        base.location = capitalize(nonStop[nonStop.length - 1]);
      }
    }
  }

  const acres = extractAcres(lower);
  if (acres) base.acres = acres;

  const crop = extractCrop(lower);
  if (crop) base.crop = crop;

  const hours = extractDurationHours(lower);
  if (hours) {
    base.duration_hours = hours;
    base.duration_minutes = Math.round(hours * 60);
  }

  const mins = extractDurationMinutes(lower);
  if (mins) {
    base.duration_minutes = mins;
    base.duration_hours = Number((mins / 60).toFixed(2));
  }

  if (previousContext && (previousContext.equipment_type || previousContext.location || previousContext.timeframe)) {
    base.intent = 'book_equipment';
    base.confidence = 0.9;
    return base;
  }

  const classification = classifyIntent(tokens, base.equipment_type, base.location);
  base.intent = classification.intent;
  base.confidence = classification.confidence;

  return base;
}

module.exports = { analyzeTranscript };
