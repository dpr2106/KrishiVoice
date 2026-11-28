# KrishiVoice — 3-Day Task-Based Roadmap

This structured plan breaks down KrishiVoice into sequential, testable milestones so you can build and verify one unit at a time.

---

## 📅 Day 1: Core Foundation & Intent Engine (Backend + DB)
**Goal:** Build and verify the offline-ready backend, SQLite database, and voice intent matching engine.

- [ ] **Task 1.1 — Database & Seeding**
  - Setup SQLite via `better-sqlite3`.
  - Create `providers` and `bookings` tables with foreign keys and WAL mode.
  - Seed 7+ realistic equipment providers (tractors, harvesters, cultivators across Bhavanipuram, Guntur, Vijayawada).
  - Verify with `npm run seed`.

- [ ] **Task 1.2 — Provider Matching Engine**
  - Implement `server/src/services/matcher.js` (`findProvider(equipmentType, location)`).
  - Test exact matches, location filtering, and availability toggles.

- [ ] **Task 1.3 — Intent Extraction Service**
  - Implement `server/src/services/wisprFlow.js` (NLP + regex fallback for Hinglish/Telugu code-switching).
  - Extract `{ equipment_type, timeframe, location }`.
  - Handle missing entity detection for error recovery.

- [ ] **Task 1.4 — REST API Endpoints & Jest Tests**
  - Implement `POST /api/booking`, `GET /api/bookings`, and `GET /api/health`.
  - Add Jest unit and integration tests.
  - Verify backend test suite runs green.

---

## 📅 Day 2: Mobile-First Voice UI (Frontend)
**Goal:** Create the high-contrast, one-button farmer interface with voice interaction and spoken feedback.

- [ ] **Task 2.1 — React + Tailwind Setup**
  - Initialize client with Vite, React, and Tailwind CSS.
  - Configure high-contrast outdoor green theme (`#1B5E20`) and system typography.

- [ ] **Task 2.2 — The 150px Giant Mic Button**
  - Build press-and-hold interaction with animated soundwave ripples.
  - Add status indicators: "Hold and speak" / "दबाकर बोलें".

- [ ] **Task 2.3 — Audio Capture & Browser TTS Readout**
  - Integrate Web Speech API (`SpeechRecognition`) with audio fallback.
  - Implement Browser SpeechSynthesis for speaking booking confirmations aloud.

- [ ] **Task 2.4 — UI State Machine**
  - Implement states: `IDLE` (with live Trust Feed) → `LISTENING` → `PROCESSING` → `CONFIRMED` (green checkmark + receipt) or `ERROR_RECOVERY` (amber pulse + follow-up prompt).

- [ ] **Task 2.5 — Evaluator Quick-Test Chips**
  - Add clickable sample prompt chips (e.g. *"Tractor tomorrow morning in Bhavanipuram"*) so judges can test instantly without needing microphone permissions.

---

## 📅 Day 3: Dockerization, Pitch Deck & Submission Materials
**Goal:** Package the project for 1-command startup and generate all required submission assets.

- [ ] **Task 3.1 — Docker Setup**
  - Create `Dockerfile` and `docker-compose.yml`.
  - Verify single command `docker compose up` starts the full stack with ZERO secret keys.

- [ ] **Task 3.2 — Pitch Deck (PDF)**
  - Author executive pitch deck covering Problem, Users, Tech Dependencies, and Launch Plan.
  - Export to PDF (< 10 MB).

- [ ] **Task 3.3 — YouTube Demo Script & Walkthrough**
  - Create a 2.5-minute video recording script covering the live product walkthrough.
  - Final end-to-end rehearsal.
