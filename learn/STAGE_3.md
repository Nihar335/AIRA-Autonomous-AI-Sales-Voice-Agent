# Stage 3: Agent brain, tools, mini-CRM

## What this stage does (1 line)
It turns a chatbot into an **agent**: the LLM can decide to *do* things (save details, check slots, book a demo, call a human), and our code safely carries them out and stores everything in a CRM.

## Files
| File | Job |
|---|---|
| `crm.py` | Database of leads, calls, appointments. Uses the **adapter pattern**. |
| `tools.py` | The 5 actions the agent is allowed to take, with guardrails. |
| `agent.py` | The brain: one `Session` per call, and `handle_turn()` = the think-act-observe loop. |

## 1. Chatbot vs agent (the key idea)
- **Chatbot:** text in, text out.
- **Agent:** has a goal (qualify and book), can **choose actions** (tools), sees the results, and decides again. That loop is what "agentic AI" means.

The loop in `handle_turn()`:
```
customer speaks -> RAG facts -> LLM returns JSON
   {"tool": "check_availability"} -> our code runs it -> result goes back -> LLM thinks again
   {"tool": null, "reply": "..."} -> we speak the reply
```
Maximum 3 tools per turn, so it can never loop forever (and burn money).

## 2. How tool calling works here
The LLM always answers in this JSON shape:
```json
{"thought": "customer agreed to Thursday 3pm, booking it",
 "tool": "book_appointment",
 "args": {"slot": "2026-11-27 15:00"},
 "reply": "",
 "language": "en"}
```
- `thought` = its reasoning in one line. We show it on the live cockpit, so you can **see the agent think**.
- `language` = which language it replied in. Used later to pick the right TTS voice.

**Why JSON and not the providers' built-in "function calling"?** Gemini and Groq each have their own format. Our JSON contract works the same on both, so the automatic fallback from Stage 1 keeps working. It is also easier to explain and debug. (Native function calling is a one-file upgrade in `llm.py`.)

## 3. Guardrails: the LLM suggests, our code decides
- `book_appointment` only accepts a slot that is **really free**. Test:
  `slot "2020-01-01 10:00" -> {"booked": false, "error": "That time is not available.", "free_slots": [...]}`.
  The LLM sees the error and offers real slots instead. No double bookings, no invented times.
- `run_tool()` catches unknown tools and wrong arguments, and returns an error instead of crashing the call.
- `update_lead()` only writes **allowed columns**, and uses `?` placeholders, so data from the LLM can never inject SQL.

## 4. RAG on every turn (design choice)
We search the knowledge base **before** calling the LLM, by code. The alternative (the LLM asks for a search as a tool) costs an extra LLM call, which means about 1 more second of silence on a phone call. The `search_knowledge` tool still exists for when the customer jumps topics.

## 5. The system prompt (`SYSTEM_PROMPT` in agent.py)
This is the agent's job description. Read it once fully. Key parts:
- **Goals in order:** understand, answer from facts only, qualify (BANT), book a demo, hand off when needed.
- **Voice rules:** 1-3 sentences, no lists or emojis (it will be spoken aloud).
- **Language rules:** reply in the customer's language and script; switch when they switch.
- **Today's date** is inserted, so "tomorrow at 3" works.
- `{context}` = RAG facts, `{memory}` = previous call summary.

## 6. Memory: two kinds
- **Short-term (within a call):** `session.history`. We send the whole conversation to the LLM every turn (LLMs have no memory of their own; see Stage 1).
- **Long-term (across calls):** caller's phone number -> `find_lead_by_phone()` -> last call summary goes into the prompt. Test:
  `Hi Ravi, welcome back to Aira AI!` plus `Last call: Asked about voice agent pricing.`

## 7. CRM adapter pattern
`CRMAdapter` is a contract: a list of methods every CRM must have. `SQLiteCRM` fills them in with a local database file. To use Aira CRM:
```python
_crm = SQLiteCRM()      # <- change to AiraCRMAdapter() to go live
```
Write one class whose methods call Aira CRM's API. **Nothing in the agent changes.** Strong point to make, since Aira AI has its own CRM product.

## 8. Google Calendar link (no OAuth needed for the MVP)
`calendar_link()` builds a URL that opens Google Calendar with the event pre-filled. Note the time zone conversion: 11:00 IST -> `05:30Z` (UTC), because calendar links use UTC. Production: Google Calendar API with a service account, so the event is created automatically and invites are sent.

## Try it (after keys are in `.env`)
```
.venv\Scripts\python agent.py
```
Type like a customer: "Hi, I run a dental clinic, can AI answer my calls?" then "how much?" then "book a demo tomorrow". You will see the tool calls, sources, language and latency printed.

## Likely CEO questions
- **"What makes this agentic and not a chatbot?"** It pursues a goal, chooses tools, observes results and adapts, in a bounded loop.
- **"What stops the AI from booking a wrong slot or doing something dangerous?"** It only has 5 tools; each tool validates input; the database is never exposed to the LLM.
- **"How would you add WhatsApp confirmation?"** Add one tool `send_whatsapp(message)` that calls the WhatsApp Business API, plus one line in `TOOL_DESCRIPTIONS`.
- **"Why SQLite?"** Zero setup for an MVP. At scale: PostgreSQL (managed, e.g. AWS RDS) for the CRM, Redis for live call sessions. The adapter means the swap is local to `crm.py`.
- **"Where are sessions stored?"** In memory for the MVP. With many servers they move to Redis, so any server can handle the next turn of a call.
