# Stage 1: Project setup, knowledge base, LLM connection

## What this stage does (1 line)
It gives the app a "brain socket": one file (`llm.py`) that any part of the app can call to talk to an AI model, plus the documents the agent is allowed to talk about.

## Files built
| File | Job |
|---|---|
| `requirements.txt` | The list of Python libraries we need. `pip install -r requirements.txt` installs all of them. |
| `.env.example` | A template for your secret keys. You copy it to `.env` and paste real keys there. |
| `.gitignore` | Tells Git never to upload `.env`, the virtual env, or the database. **Your keys never reach GitHub.** |
| `config.py` | Reads `.env` once and gives every other file the settings (keys, model names, folders). |
| `llm.py` | The only file that talks to Gemini / Groq. |
| `knowledge_base/*.md` | Company info, services + SAMPLE pricing, FAQ, objection handling. The agent answers from these. |

## Key ideas, in plain English

**1. API key = password for the AI service.** Gemini and Groq run the model on their servers. Our code sends text over the internet with the key; they send text back. The key goes in `.env`, never in code. Reason: code goes to GitHub, and a leaked key can be misused and billed to you.

**2. System prompt vs messages.**
- `system` = the job description ("You are a sales agent for Aira AI...")
- `messages` = the conversation so far: `[{"role":"user",...},{"role":"assistant",...}]`.
The LLM has **no memory** of its own. Every call we send the whole conversation again. That is how "memory" works in chat apps.

**3. Provider switch + automatic fallback** (`chat()` in `llm.py`):
```python
order = [config.LLM_PROVIDER] + [p for p in PROVIDERS if p != config.LLM_PROVIDER]
for name in order:
    try:  ... return answer
    except: ... try the next one
```
If Gemini hits a rate limit during the demo, Groq answers automatically. Switching the main provider = change one line in `.env` (`LLM_PROVIDER=groq`).

**4. Small differences between providers are hidden inside `llm.py`.**
- Gemini calls the assistant role `"model"`; Groq calls it `"assistant"`. We convert.
- Gemini takes the system prompt as a separate setting; Groq takes it as the first message.
The rest of the app never sees these details. This is the **adapter pattern**. We will use the same idea for the CRM in Stage 3.

**5. JSON mode (`chat_json`).** When the *code* needs to read the answer (lead score, sentiment, which tool to call), we ask the model to reply in JSON, then turn it into a Python dict with `json.loads`. Free text is for humans. JSON is for code.

**6. Latency.** `time.perf_counter()` before and after the call gives milliseconds. We show this on the dashboard later because in voice calls, speed matters more than anything.

**7. Temperature.** 0 = steady and repeatable (good for scoring and JSON). Higher = more creative. We use 0.4 for talking and 0.2 for JSON.

## Why Gemini + Groq?
- Both have **free tiers**, so the MVP costs Rs 0.
- Gemini Flash: good at multiple languages (Hindi, Kannada), cheap, and also gives us **embeddings** for RAG (Stage 2).
- Groq: very low latency (runs Llama on custom chips), a good backup.
- Neither is locked in. Adding OpenAI or Claude = one more `_call_xxx` function.

## Try it yourself (after you add keys to `.env`)
```
.venv\Scripts\python llm.py
```
You should see a Hinglish hello and a JSON sentiment answer, each with the provider name and milliseconds.

## Likely CEO questions
- **"Why not just call the API directly everywhere?"** One wrapper = one place to change provider, add retries and fallback, measure latency and control cost.
- **"What if Gemini goes down during a live call?"** Automatic fallback to Groq inside the same request. The caller notices nothing.
- **"Where are the keys stored?"** In `.env` locally, which Git ignores. In production they go in a secrets manager (for example AWS Secrets Manager or GCP Secret Manager), never in code.
- **"Why is the pricing in a markdown file and not in the prompt?"** Business people can edit documents without touching code, and RAG (next stage) picks the right part only, so the prompt stays small and cheap.
