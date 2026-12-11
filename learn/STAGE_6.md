# Stage 6: Frontend: call screen, live cockpit, insights dashboard

## What this stage does (1 line)
One web page (`frontend/index.html`) where you **talk to Aria by voice**, watch **what she is thinking in real time**, and see **all leads, demos and call summaries** in a dashboard.

## Why one plain HTML file (no React)?
- No build step, no npm, nothing that can break at 8:30 am.
- Every line is readable HTML, CSS and JavaScript, so you can explain and change it live.
- FastAPI serves it directly (`app.mount("/", StaticFiles(...))` in `main.py`), so one command runs everything.
- Production: a React or Next.js app calling the same API. The API does not change.

## The page has 3 parts

### 1. Call screen (left)
- **Phone number**: identifies the caller. Use the same number again to show **returning-caller memory** (purple 🧠 banner with last call's summary).
- **Language dropdown**: tells Chrome's speech recognition which language to listen for (`en-IN`, `hi-IN`, `kn-IN`, `te-IN`).
  **Auto-switch:** if the customer starts speaking Kannada and Aria replies in Kannada, the microphone switches to Kannada automatically for the next turn.
- **Natural voice** checkbox: on = edge-tts neural voice (better quality, about 2 s); off = browser voice (instant). Use it to demonstrate the latency trade-off live.
- **Hands-free**: after Aria finishes speaking, the mic turns on by itself, like a real phone call.
- **🎙️ mic button**: also **barge-in**: click while Aria is speaking and she stops, so you can interrupt her (real callers do this all the time).
- **Text box**: type instead of speaking. A backup if the mic misbehaves during the interview.

### 2. Live cockpit (right): "see the agent think"
| Card | Shows | Comes from |
|---|---|---|
| Lead score | 0-100 + hot/warm/cold + intent | `analysis.py` (background, polled every 1.2 s) |
| Sentiment | label, emotion, **trend line** across the call, upset alert | `analysis.py` |
| BANT | each item ✔ clear / ◐ partial / ○ unknown + what the customer said | `analysis.py` |
| Latency | RAG / LLM / Voice / Total ms bars + which LLM answered | the turn response |
| Reasoning & actions | 📚 facts found with **sources**, 🛠️ tools called with results, 💭 the agent's thought | the turn response |
| Insights | buying signals, objections, next best action | `analysis.py` |
Plus banners: 📅 **demo booked** with a Google Calendar link, 🙋 **human handoff**.

### 3. Insights dashboard (tab)
Stats (calls, leads, hot leads, demos, handoffs, average score, **average response time**), a CRM leads table, booked demos with calendar links, and every call summary with outcome, next steps and the full transcript.

## Key code ideas
**Two ways data reaches the screen:**
1. **Request-response:** `sendTurn()` posts the text, and the reply comes back with audio, sources, tools and latency. Shown immediately.
2. **Polling:** `pollLive()` asks `/api/call/{id}/live` every 1.2 s for the background analysis. (Production: WebSockets or Server-Sent Events push updates instead of asking repeatedly.)

**Speech-to-text** (`startListening`):
```js
recognizer.lang = $("lang").value;   // "kn-IN" etc.
recognizer.interimResults = true;     // show words while the customer is still talking
```
When the customer stops speaking, `onend` sends the final text.

**Speaking** (`speak`): if the server sent MP3 audio (base64), play it; otherwise `speechSynthesis` (browser voice) in the right language. Either way, the call never goes silent.

**Security:** every piece of text from the LLM or the customer goes through `esc()` before it is put on the page. Without it, a customer saying `<script>...` could run code in the sales team's dashboard (**XSS** attack).

## Tested
- Full flow in the browser: start call → greeting with neural voice → customer message → reply → end call → summary popup → dashboard with the lead, call and transcript.
- Cockpit filled with sample data: score 78 HOT, sentiment trend, BANT, latency bars, RAG sources, `book_appointment` tool trace and booking banner all render correctly.
- With no keys: polite "technical issue, connecting you to our team" + lead flagged `needs_human`.

## How to run it
```
.venv\Scripts\python -m uvicorn main:app --reload
```
Open **http://localhost:8000 in Google Chrome** (speech recognition works in Chrome and Edge, not Firefox). Allow the microphone.

## Demo script for the interview (about 3 minutes)
1. Start call (English). "Hi, I run a dental clinic in Jayanagar. We miss a lot of calls after 7 pm." → point at RAG sources and the BANT need turning ✔.
2. "How much would this cost?" → price from the document, with **source shown**, said as "indicative".
3. "Hmm, kitna discount mil sakta hai?" (Hinglish) → it switches language, and the cockpit shows the price objection.
4. "Okay, book a demo tomorrow at 3." → watch `check_availability` and `book_appointment` in the trace, then the calendar banner.
5. "What's the capital of France?" → it does not guess.
6. End call → summary popup → dashboard.
7. **Start a new call with the same phone number** → "Welcome back, Dr. ..." (memory).
8. Optional: switch to Kannada and say ನಮಸ್ಕಾರ.

## Likely CEO questions
- **"Is this a real phone call?"** It is the browser as the phone. The same backend plugs into Exotel or Twilio for real numbers; only the audio layer changes.
- **"Why polling and not WebSockets?"** Simpler for an MVP and good enough at 1 update per second. WebSockets come with streaming audio in production.
- **"What can a supervisor do with the cockpit?"** Watch many calls live, see upset customers (alert) and take over before the lead is lost.
