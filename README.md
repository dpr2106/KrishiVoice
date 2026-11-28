# 🌾 KrishiVoice

**Voice-First Farm Equipment Rental Platform**

> Making on-demand agricultural machinery accessible to rural India through the most natural interface: speaking.

---

## 💡 Problem
Smallholder farmers in rural India need short-term farm equipment rentals (tractors, harvesters, cultivators), but existing "Uber for tractors" apps fail because complex GUIs — drop-down menus, calendar pickers, text inputs — create a digital literacy barrier. **The screen itself is the barrier.**

## 🚀 Solution
KrishiVoice replaces the entire booking UI with a **single giant microphone button**. A farmer presses and speaks naturally in their regional language (English, Hindi/Hinglish, or Telugu):

> *"I need a 45 HP tractor tomorrow morning for my 2-acre field in Bhavanipuram."*

The system:
1. Extracts structured intent (`equipment_type`, `timeframe`, `location`).
2. Matches an available nearby equipment owner in SQLite.
3. Speaks the confirmation aloud via Text-to-Speech and displays a high-contrast receipt card.
4. Supports multi-turn conversational recovery if details like village or time are missing.

---

## ⚡ Quick Start (One Command — Zero Secret Keys Needed)

### Option 1: Docker (Recommended)
```bash
docker compose up --build
```
Once running, open **http://localhost:3001** in your browser!

### Option 2: Local Development
**1. Start Backend:**
```bash
cd server
npm install
npm test
npm start
```
**2. Start Frontend:**
```bash
cd client
npm install
npm run dev
```
Open **http://localhost:5173**.

---

## 🛠️ Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons, Web Speech API (STT & TTS)
- **Backend:** Node.js, Express.js
- **Database:** SQLite (`better-sqlite3` with WAL mode & auto-seeding)
- **Testing:** Jest & Supertest (13 passing unit & API tests)
- **Containerization:** Multi-stage Docker + Docker Compose
