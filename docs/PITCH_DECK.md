# KrishiVoice — Pitch Deck Content
*(Ready to export to PDF — covers Problem, Users, Dependencies, and Launch Plan)*

---

## Slide 1: Title
**KrishiVoice**
*Voice-First Farm Equipment Rental for Rural India*
- **Theme:** Agriculture
- **One-liner:** One-tap conversational voice booking that connects smallholder farmers across any Indian city or village to the cheapest nearby tractors, harvesters, and cultivators — with zero typing, zero forms, and zero farmer signup.

---

## Slide 2: The Problem
**The Screen Itself Is the Barrier**
- India has over 120 million smallholder farming households who urgently need short-term equipment (tractors, harvesters, cultivators, tillers) during narrow sowing and harvest windows.
- Existing "Uber for Tractors" apps fail in rural India because they demand digital literacy: drop-down menus, calendar pickers, English forms, and complex sign-up flows.
- Elderly and low-literacy farmers abandon these apps, fall back to middlemen markups, or overpay because they cannot compare equipment rates across local sellers.

---

## Slide 3: Our Target Users
**Two-Sided Rural Marketplace Built for Accessibility**
1. **Smallholder & Elderly Farmers (Zero Signup Required):**
   - Speak Hindi, Telugu, or English with code-switching and regional accents (*"I want culti for 2 acre paddy"*).
   - Work outdoors in noisy fields on budget Android phones over patchy 3G.
   - Trust neighbor activity (live booking feed) and spoken confirmations.
2. **Local Equipment Owners / Partners (Dedicated Partner Portal):**
   - Tractor, harvester, and cultivator owners sign up once with mobile number, hourly rate, and city/village.
   - Receive instant voice-extracted farmer requests with field size, duration (minutes/hours), and attachments, and dispatch with a 1-tap ETA.

---

## Slide 4: The Solution — KrishiVoice
**1-Tap Hands-Free Voice-to-Dispatch**
1. **Tap Once & Speak Naturally:** Auto-GPS detects the farmer's city; Web Audio high-pass filtering suppresses outdoor wind and engine noise; 1.8s auto-silence detection submits automatically without needing a second tap.
2. **Smart Cost & Seller Analysis:** AI queries all compatible local sellers in SQLite, selects the **cheapest compatible machine**, calculates prescribed time and cost from field acreage/crop, and speaks a tailored follow-up (asking timing, minutes/hours, or attachments).
3. **Full-Screen Spoken Confirmation & Live ETA:** Displays a full-screen green checkmark, reads confirmation aloud in the farmer's language, and speaks live updates when the Partner accepts with an ETA (e.g., *"Arriving in 10 minutes"*).
4. **Offline 3G Resilience:** Saves requests locally if connectivity drops and auto-syncs when online.

---

## Slide 5: What It Depends On (Architecture & Dependencies)
**Modular, Zero-Key Evaluable Stack**
- **Frontend:** React 18, Vite, Tailwind CSS, Web Audio API (`BiquadFilterNode` 120 Hz high-pass noise filter + `noiseSuppression`), Web Speech API (`SpeechRecognition` & `SpeechSynthesis`), Browser Geolocation + OpenStreetMap Nominatim.
- **Speech-to-Intent Pipeline (`POST /api/wispr-flow` & `POST /api/booking`):**
  - Placeholder integration ready for **Wispr Flow API** (`WISPR_FLOW_API_KEY`).
  - **Groq Whisper (`whisper-large-v3-turbo`) + Groq AI (`openai/gpt-oss-20b`)** when `GROQ_API_KEY` is configured.
  - **Zero-Key Fallback (`nluEngine.js`):** Dynamic DB-driven multilingual NLU + fuzzy accent matcher so `docker compose up` starts and runs 100% with **zero secret keys**.
- **Backend & Data:** Node.js, Express, SQLite (`better-sqlite3`), Open-Meteo live weather (free, zero key).

---

## Slide 6: Launch Plan
**From Pilot Clusters to District Scale**
- **Phase 1 — Regional FPO Pilot (Months 1–2):**
  - Onboard 30+ local tractor and harvester owners across Tier-2/3 agricultural hubs (Pune, Indore, Jaipur, Lucknow, Karnal) via the Partner Portal.
  - Distribute KrishiVoice via Farmer Producer Organizations (FPOs), village WhatsApp groups, and Gram Panchayat kiosks.
- **Phase 2 — Deep Vernacular & IVR Telephony (Months 3–4):**
  - Upgrade to full production Wispr Flow / Bhashini ASR for 12+ regional Indian dialects.
  - Add missed-call / toll-free IVR voice channel for feature-phone farmers.
- **Phase 3 — Monetization & Scale (Months 5–6):**
  - Always free for farmers; small flat dispatch fee or verified-lead subscription for equipment owners and Custom Hiring Centres (CHCs).
