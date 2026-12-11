# Stage 8: What broke in the real test, and how we fixed it

These are your best answers to **"What was the hardest part?"** and **"What did you learn?"**. Every one really happened tonight.

## 1. Model names had been retired
`gemini-2.5-flash` → "no longer available to new users". `llama-3.3-70b-versatile` → "model not found".
**Fix:** listed the models each key can use and picked current ones. Model names live in `.env`, so **no code change** was needed.
**Lesson:** AI models change every few months. Never hard-code a model name.

## 2. Gemini overloaded (503 "high demand")
Most Gemini chat models were refusing requests at night.
**Fix:** made **Groq the main provider**, Gemini the backup.

## 3. Groq free tier: tiny per-minute token limits, plus a silent 30-second wait
Each agent reply uses about 2,000 tokens. The free tier allows only a few thousand tokens per minute **per model**. When hit, the Groq library **silently waited and retried**, so replies took **14-29 seconds**.
**Fix (llm.py):**
- `max_retries=0` → **fail fast**, don't wait.
- A **chain of 5 models** (`qwen3.8-27b → gpt-oss-120b → gpt-oss-20b → gemini-3.5-flash-lite → gemini-3.8-flash → ...`). Each model has its **own limit**, so together they give about 5× the capacity.
- Background analysis uses **Gemini first** (`prefer="gemini"`), so it doesn't use up the Groq limit the live call needs.
**Result:** replies in **0.4-2.5 s**; when Qwen hits its limit, GPT-OSS answers in about 2 s and the caller never notices.

## 4. The model stopped answering in JSON after a few turns → call crashed
Aria's earlier replies were stored in the history as plain text, so the model copied that style. Groq rejected the non-JSON reply, the backup was overloaded, and the call crashed.
**Fix:**
- Store the agent's replies in the history **as JSON** (`remember_reply()` in agent.py), so the model keeps the format.
- If a reply still isn't JSON, **use the text as the reply** instead of crashing (Groq's `failed_generation` and the plain-text rescue in `chat_json`).
**Lesson:** LLMs imitate the conversation they see. Consistency in, consistency out.

## 5. "How much would this cost?" retrieved the wrong prices
The question alone doesn't say *what* "this" is, so search found automation pricing.
**Fix:** `rag_query()`: if the question has a follow-up word (this, it, that, iska, yeh...), add the previous customer message to the search. Now it finds voice-agent pricing.

## 6. Gemini embeddings slow (1.2-4.7 s) → each turn waited 3-6 s just for search
**Fix (rag.py):**
- Wait at most **1.2 s**, then use instant keyword search.
- **Circuit breaker:** after one slow call, skip embeddings for 60 s (0 ms searches), then try again.
- **Cache:** a slow answer that arrives late is saved, so the same question next time takes 0 ms.
**Result:** RAG went from **3-6 s to 0 ms** in the browser test.

## 7. Behaviour fixes found by actually talking to it
| Problem | Fix |
|---|---|
| Hinglish reply was 4 sentences, said "bees ghante" (20 h) instead of 24 h | Rule: max 2 sentences, under 35 words; explain "24x7" |
| Promised "no discounts", which is not in any document | Added a grounded "Can I get a discount?" answer to `04_objections.md` |
| Answered "capital of France = Paris" | Rule 6: politely decline off-topic questions, steer back |
| Kept asking for email instead of booking; later claimed a booking that didn't exist | Rule: book IMMEDIATELY when the customer agrees; never say "booked" unless the tool returned `booked: true` |
| Returning caller: didn't know the demo was booked | Memory now includes "Demos already booked" from the CRM |
| Spoke dates as "2026-11-26 15:00" | Rule: say "tomorrow at 3 PM" |
| Dashboard showed the word "null" for budget | CRM and analysis now treat "null", "unknown" etc. as empty |

## Final verified results (real AI, real voices)
- Full demo in the browser: greeting → clinic problem → price (from documents, with source) → booking (11 AM taken → offered 3 PM → **booked**, calendar banner) → summary (**HOT, score 89, outcome demo_booked**, next steps) → dashboard.
- Returning caller: "We also booked a demo for tomorrow at three PM." In Kannada: "ನಿಮ್ಮ ಡೆಮೊ ನಾಳೆ ಸಂಜೆ ಮೂರು ಗಂಟೆಗೆ ಇದೆ" (your demo is tomorrow at 3 PM).
- Latency per turn: RAG 0 ms · LLM 0.5-2.5 s · natural voice ~2-2.5 s (untick "Natural voice" for instant browser speech).

## Before the interview (5 minutes)
1. Start the server and open http://localhost:8000 **in Chrome** (the mic does not work inside this app's preview pane).
2. Do one warm-up call, then **delete the test data** so the dashboard starts clean: stop the server, delete `data\crm.db`, start again.
3. Free-tier limits reset every minute. If replies get slow during the demo, wait a few seconds between turns, or untick "Natural voice".
