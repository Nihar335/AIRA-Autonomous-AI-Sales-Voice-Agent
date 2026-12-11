# Stage 5: Web server (FastAPI) + voice (STT/TTS)

## What this stage does (1 line)
`main.py` turns our Python agent into a **web API** the browser can call, and `tts.py` gives the agent a **natural Indian voice** in 4 languages.

## The end-to-end workflow (memorise this, it is a mandatory item)
```
 Customer speaks
   -> (1) Chrome speech-to-text turns voice into text          [browser, free]
   -> (2) POST /api/call/turn  {session_id, text}
   -> (3) RAG finds facts  ->  LLM decides, maybe uses tools    [agent.py]
   -> (4) reply text -> MP3 with edge-tts neural voice          [tts.py]
   -> (5) JSON back: reply + audio + sources + latency
   -> (6) Browser plays the audio, shows reply and sources
   -> (7) AFTER responding: sentiment + BANT in the background [analysis.py]
   -> (8) Cockpit polls GET /api/call/{id}/live every second
 Call ends -> POST /api/call/end -> summary saved to CRM -> dashboard
```

## The API endpoints
| Method + path | What it does |
|---|---|
| `POST /api/call/start` | Creates a Session (looks up returning caller), returns greeting + voice |
| `POST /api/call/turn` | One customer message -> agent reply + audio + sources + latency |
| `GET /api/call/{id}/live` | Live analysis for the cockpit (sentiment, BANT, score, transcript) |
| `POST /api/call/end` | Summary + insights, saves the call, closes the session |
| `GET /api/dashboard` | All leads, calls, appointments + stats (hot leads, demos, avg latency) |
| `GET /api/health` | Which LLM, keys present, RAG mode: a quick check before the demo |

## Key ideas
**1. FastAPI + Pydantic validation.** `class Turn(BaseModel)` describes what a request must look like. Text longer than 600 characters is rejected automatically (test: status `422`) before our code runs. That is input validation and basic abuse protection for free. FastAPI also auto-creates API docs at `http://localhost:8000/docs`, which is good to show in the interview.

**2. `run_in_threadpool`.** Our agent code is normal "blocking" code (it waits for the LLM). Running it in a thread means one slow call does not freeze the server for other callers.

**3. Background tasks = zero added latency.**
```python
background.add_task(analyze_turn, session)
```
The customer gets the reply first; sentiment and scoring run afterwards. The cockpit picks them up a second later.

**4. Graceful failure.** If the LLM completely fails, the customer hears "Sorry, I'm having a small technical issue. Let me connect you to our team." and the lead is marked `needs_human` in the CRM (tested). Never a silent line, never a lost lead.

**5. STT: speech to text** happens in the **browser** (Chrome's Web Speech API, Stage 6) with language codes `en-IN`, `hi-IN`, `kn-IN`. Free, no audio upload. Production: a streaming STT service (Deepgram, Google STT, or Sarvam AI for Indian languages) over a WebSocket or phone line.

**6. TTS: text to speech** (`tts.py`) uses **edge-tts**, Microsoft's neural voices, free. One female voice per language (`en-IN-Neerja`, `hi-IN-Swara`, `kn-IN-Sapna`, `te-IN-Shruti`), so "Aria" sounds like one person. The audio comes back as **base64** text inside the JSON, so it is one round trip.
- Real issue found while building: version 7.0.0 got **403 Forbidden** from Microsoft. Upgrading to 7.3.1 fixed it. A good honest story about why free services are fine for an MVP, but production needs a paid TTS with an SLA (Azure Speech, ElevenLabs, Google TTS).

**7. Latency: the number that matters most in voice.** Every response returns:
```
"latency": {"rag_ms": .., "llm_ms": .., "tts_ms": .., "total_ms": ..}
```
Measured: edge-tts takes about **1.5-2.5 s**, the biggest part. So I added a **"fast voice" option** (`natural_voice: false`): the browser speaks instantly with its built-in voice, total about 0.4 s plus LLM time. It is a real **quality vs speed trade-off** you can switch live in the demo.

## Latency roadmap (great answer to "how would you make it faster?")
1. **Stream** LLM tokens and start TTS on the first sentence, not the whole reply (saves about 1 s).
2. Streaming STT with voice activity detection (know the customer stopped talking within about 300 ms).
3. Keep a persistent TTS connection instead of reconnecting each turn.
4. Use a fast model (Groq / Gemini Flash) for the conversation, and slower models only in the background.
5. Speech-to-speech models (Gemini Live, OpenAI Realtime) for under 1 second responses.

## Try it
```
.venv\Scripts\python -m uvicorn main:app --reload
```
Open `http://localhost:8000/docs` and test the endpoints with the "Try it out" buttons. (The call screen arrives in Stage 6.)

## Likely CEO questions
- **"Why FastAPI and not Flask or Node?"** Async support for many simultaneous calls, automatic validation, auto-generated docs, and Python is where the AI libraries are.
- **"How would this work on a real phone line?"** Replace the browser with a telephony provider (Exotel or Knowlarity in India, Twilio globally). They stream call audio over a WebSocket to our server. The agent, RAG, tools and CRM stay exactly the same; only the audio input and output layer changes.
- **"Sessions are in a Python dict. What if the server restarts?"** Correct, MVP only. In production, sessions go to Redis with a time limit, so any server can continue any call and a restart loses nothing.
- **"How do you handle 1,000 calls at once?"** Stateless servers behind a load balancer, sessions in Redis, LLM and TTS calls are network calls (I/O-bound), so each server handles many calls concurrently. Full plan in the scaling doc (Stage 7).
