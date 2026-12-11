# Stage 4: Sentiment, lead scoring (BANT), language, call summary

## What this stage does (1 line)
While the customer talks, `analysis.py` works out **how they feel**, **how ready they are to buy**, and **which language they speak**. When the call ends, it writes a **summary with next steps** into the CRM.

## Three jobs, three different techniques
| Job | How | Why this way |
|---|---|---|
| Language detection | **Pure code** (which alphabet is used) | Instant (0 ms) and 100% reliable for scripts. No need to pay an LLM for this. |
| Sentiment + BANT per turn | **LLM in JSON mode**, runs **in the background** | Needs understanding ("we're a team of 3" = small budget hint). Background = the customer never waits for it. |
| Call summary | **LLM once**, at the end | One call per conversation, so very cheap. |

**Point for the CEO:** use AI only where it adds value. Simple, rule-based code is faster, cheaper and fully reliable where it works.

## 1. Language detection (`detect_language`)
Every alphabet has its own Unicode range:
```python
if re.search(r"[ಀ-೿]", text): return "kn"   # Kannada letters
if re.search(r"[ऀ-ॿ]", text): return "hi"   # Devanagari (Hindi)
```
**Hinglish** (Hindi in English letters) has no special alphabet, so we count common Hindi words (`kitna`, `hai`, `mujhe`...). Two or more means Hinglish. Test:
```
en        <- How much does it cost?
hinglish  <- Mujhe batao kitna paisa lagega
hi        <- मुझे डेमो चाहिए
kn        <- ನಮಸ್ಕಾರ, ಬೆಲೆ ಎಷ್ಟು?
```
The result goes into the agent's prompt as a hint, and later chooses the correct TTS voice and speech-recognition language.

## 2. BANT lead qualification
BANT is the classic sales checklist: **B**udget, **A**uthority (decision maker?), **N**eed, **T**imeline. The agent asks about these naturally. After each turn, the LLM **extracts** what the customer said and marks each item `unknown`, `partial` or `clear`.

**Key design choice: the LLM extracts facts, the CODE calculates the score** (`lead_score`):
```python
BANT_WEIGHTS = {"need": 35, "budget": 25, "authority": 20, "timeline": 20}
STATUS_FACTOR = {"clear": 1.0, "partial": 0.5, "unknown": 0.0}
score += 5 * sentiment_score      # mood: at most +/- 5 points
if demo_booked: score += 10
```
Tiers: **hot** >= 70, **warm** >= 40, **cold** below 40.
Why? If you ask an LLM "score this lead out of 100", it might say 72 today and 65 tomorrow for the same call, and nobody can explain why. Our formula is **consistent, explainable, and the sales head can change the weights**. Need weighs most: without a need, there is no sale.

## 3. Sentiment
Each customer message gets `sentiment` (positive/neutral/negative), a score from -1 to +1, and an `emotion` word (curious, frustrated...). We keep a **history** for the trend line on the dashboard.

**Escalation rule:** two strongly negative turns in a row creates an alert, "consider human handoff". This works together with the agent's own `handoff_to_human` tool.

## 4. Extra insights per turn
`intent`, `buying_signals` ("asked about delivery time"), `objections` ("price too high") and `next_best_action`. These appear live in the cockpit (Stage 6). A human supervisor can see what is happening in every call at once.

## 5. End-of-call summary (`end_call`)
One LLM call turns the transcript into: summary, needs, objections, **outcome** (demo_booked / interested / needs_follow_up / handed_to_human / not_interested), **next steps for the sales team**, follow-up plan, and feedback on the agent itself. It is **always in English**, even if the call was in Kannada, so the whole sales team can read it.

This summary is also the **long-term memory**: next time the same number calls, Stage 3 loads it and the agent says "welcome back".

## 6. Everything has a fallback
Without keys (tested):
```
[analysis] LLM failed, using keyword sentiment.
turn: negative 0 cold
end: {'summary': 'Automatic summary unavailable. See transcript.', 'outcome': 'needs_follow_up', ...}
```
The call still finishes and is still saved in the CRM. A broken analysis must never break a live customer call.

## Likely CEO questions
- **"Doesn't analysing every turn double your LLM cost?"** It is a small JSON call, it runs in the background (no added latency), and it could use a cheaper model or run every 2nd turn. The summary is one call per conversation.
- **"How accurate is the sentiment?"** Good enough to sort calls and raise alerts. For production: compare it with labels from human reviewers on 200 real calls, and adjust the prompt and thresholds.
- **"Why BANT and not something else?"** It is simple and widely known. The weights are one dictionary, so we could switch to MEDDIC or Aira AI's own criteria easily.
- **"How does the sales team use this?"** Hot leads with a booked demo appear at the top of the dashboard with the summary and next steps, so nobody listens to recordings.
