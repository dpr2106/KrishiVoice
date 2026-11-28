# KrishiVoice — 2.5-Minute YouTube Demo Script

**Goal:** Show the complete two-sided product working live in under 3 minutes (split screen or two browser tabs: **Farmer Screen** + **Partner Portal**).

---

### [0:00 – 0:25] Hook & The Problem
- **Visual:** Show KrishiVoice on mobile view (`http://localhost:3001`, 390x844) — clean deep green screen, single central mic button, auto-scrolling Trust Feed.
- **Narration:**
  > "Smallholder and elderly farmers in India struggle with existing tractor rental apps because complex menus, calendars, and signup forms are a barrier. With KrishiVoice, **farmers need zero signup and zero typing — voice is the entire interface.**"

### [0:25 – 1:15] 1-Tap AI Requirements & Cheapest Seller Analysis
- **Visual:** Tap the giant green mic button **once** and say: *"I want a tractor"* (or *"I want culti for 2 acre paddy"*). Show the outdoor noise filter badge, 1.8s auto-silence submit, and the AI speaking a tailored follow-up asking for minutes/hours, attachment, and timing.
- **Action:** Reply naturally when the mic auto-reopens: *"45 minutes tomorrow morning with trolley"*.
- **Visual:** Show the full-screen green checkmark confirmation, estimated cost (`₹488`), and hear the spoken TTS confirmation.
- **Narration:**
  > "Watch how a 70-year-old farmer taps just once. Our outdoor noise filter suppresses wind, Groq Whisper transcribes rural speech, and our engine checks all sellers in SQLite, picks the cheapest compatible machine, and asks only the relevant follow-up questions before confirming aloud."

### [1:15 – 2:00] Live Two-Sided Partner Portal & Real-Time ETA
- **Visual:** Switch to Tab 2 (`Partner` → click Ravi Kumar quick login). Show the new `45 mins • trolley` request glowing as `New Request`. Click **Accept • 10 min**.
- **Visual:** Switch back to Tab 1 (Farmer Confirmation screen). Watch it flip live to **"Owner En Route (10 min)"** and hear it announce aloud: *"Great news! Ravi Kumar accepted your request and is arriving in 10 minutes!"*
- **Narration:**
  > "While farmers never have to sign up, equipment owners use the Partner Portal to manage incoming voice requests and dispatch with a single tap — notifying the farmer aloud in real time."

### [2:00 – 2:30] Zero-Key Docker & Test Verification
- **Visual:** Show terminal running `npm test` (20/20 tests passing) and `docker compose up` with zero secret keys required.
- **Narration:**
  > "KrishiVoice supports English, Hindi, and Telugu, works across any Indian city, queues requests offline, and starts anywhere with a single `docker compose up` command and zero secret keys. Thank you!"
