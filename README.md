<div align="center">

# AIRA: Autonomous AI Sales Voice Agent

**An AI sales agent that answers phone-style calls in five Indian languages, qualifies the lead, books the demo and logs it in a CRM, showing its reasoning live as it goes.**

### [▶ Talk to AIRA live](https://nihar335-aira.hf.space/#customer)

Nothing to install. Open the link, press **Start call**, allow the microphone and talk to AIRA in English, Hindi, Hinglish, Kannada or Telugu.

[![Talk to AIRA live](https://img.shields.io/badge/Live_app-Talk_to_AIRA-f5b301?style=for-the-badge&logo=huggingface&logoColor=white)](https://nihar335-aira.hf.space/#customer)
[![Sample call](https://img.shields.io/badge/Preview-Hear_a_sample_call-555555?style=for-the-badge&logo=googlechrome&logoColor=white)](https://nihar335.github.io/AIRA-Autonomous-AI-Sales-Voice-Agent/)
[![Architecture](https://img.shields.io/badge/System-Architecture-2563eb?style=for-the-badge&logo=diagramsdotnet&logoColor=white)](https://nihar335.github.io/AIRA-Autonomous-AI-Sales-Voice-Agent/architecture.html)

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-8E75B2?logo=googlegemini&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-Whisper_%2B_LLMs-F55036)
![MCP](https://img.shields.io/badge/MCP-tool_server-111111)
![Tests](https://img.shields.io/badge/tests-64_passing-brightgreen)

<a href="https://nihar335-aira.hf.space/#customer">
  <img src=".github/assets/aira-sample-call.jpg" alt="AIRA's call page playing the sample call: a dental clinic owner asks about pricing and AIRA quotes the Starter plan" width="900">
</a>

</div>

> **Where it runs.** The live app is the full AIRA server on a free [Hugging Face Space](https://huggingface.co/spaces/Nihar335/AIRA). If nobody has used it for a while it sleeps, and the first visit takes about a minute to wake it. Its storage is not kept, so calls and leads reset when it restarts. The [preview on GitHub Pages](https://nihar335.github.io/AIRA-Autonomous-AI-Sales-Voice-Agent/) opens instantly and plays a recorded sample call. To run AIRA on your own computer, see [Run it yourself](#run-it-yourself).

---

## What AIRA does

A business misses calls after hours or when the front desk is busy, and every missed call is a lost lead. AIRA picks up every call and:

- **Talks naturally** in **English, Hindi, Hinglish, Kannada and Telugu**, switching when the caller does, with barge-in (you can interrupt her).
- **Answers only from company documents** (RAG with sources) and says so when it doesn't know, instead of guessing.
- **Qualifies the lead** with a BANT score from 0 to 100 and tracks sentiment, escalating to a human when needed.
- **Books the demo**: asks the call-script questions, checks free slots, books into the CRM and Google Calendar.
- **Remembers returning callers** and writes a summary for the customer and next steps for the sales team.
- **Shows its work**: a live cockpit with the agent's reasoning, tool calls, sources and latency for every turn.

## Built like a production AI system, in 8 layers

One API call is not a product. Every customer turn passes through these layers, in order ([`layers/pipeline.py`](aria-voice-agent/layers/pipeline.py)):

| # | Layer | What it does | Code |
|---|---|---|---|
| 1 | **LLM gateway** | Groq ⇄ Gemini fallback chain across 5 models, JSON mode, tokens and latency per call | [`llm.py`](aria-voice-agent/llm.py) |
| 2 | **Versioned system prompt** | Prompt lives in its own file; every change gets a hash recorded in traces and evals | [`prompts/`](aria-voice-agent/prompts), [`layers/prompts.py`](aria-voice-agent/layers/prompts.py) |
| 3 | **RAG** | Answers with sources and a "no guessing" threshold; public vs confidential collections | [`rag.py`](aria-voice-agent/rag.py) |
| 4 | **MCP tools** | One tool registry with JSON schemas and validation, also served over MCP | [`tools.py`](aria-voice-agent/tools.py), [`mcp_server.py`](aria-voice-agent/mcp_server.py) |
| 5 | **RBAC + OAuth** | Google sign-in; admin / manager / sales_rep / viewer / customer roles on every route and tool; audit log | [`layers/rbac.py`](aria-voice-agent/layers/rbac.py) |
| 6 | **Guardrails** | Masks card / Aadhaar / PAN / OTP, blocks prompt injection and abuse, rejects invented prices or bookings | [`layers/guardrails.py`](aria-voice-agent/layers/guardrails.py) |
| 7 | **Router + cache** | FAQ turns go to a fast model, actions to a strong one; repeated FAQs served from cache with 0 LLM calls | [`layers/router.py`](aria-voice-agent/layers/router.py), [`layers/cache.py`](aria-voice-agent/layers/cache.py) |
| 8 | **Observability + evals** | A trace per turn (spans, tokens, cost, guardrail hits) and 23 golden conversations scored by code and an LLM judge | [`layers/observability.py`](aria-voice-agent/layers/observability.py), [`evals/`](aria-voice-agent/evals) |

## System architecture

[![AIRA system architecture: browser clients, FastAPI backend with the agent pipeline, cloud LLM and speech APIs, local storage](aria-voice-agent/docs/architecture.svg)](https://nihar335.github.io/AIRA-Autonomous-AI-Sales-Voice-Agent/architecture.html)

Customer calls and staff traffic reach the FastAPI backend, which runs each turn through the agent pipeline, calls the cloud LLM and speech APIs, and writes to local storage. **[Open the full architecture page](https://nihar335.github.io/AIRA-Autonomous-AI-Sales-Voice-Agent/architecture.html)** for the end-to-end workflow, business case, scaling to 1,00,000 calls, security and costs.

## Tech stack

| Area | Tools |
|---|---|
| Backend | Python, FastAPI, Uvicorn, SQLite |
| AI models | Google Gemini and Groq (LLMs with automatic fallback), Gemini embeddings |
| Speech | Groq Whisper and Gemini speech-to-text; Microsoft neural voices (edge-tts), optional Gemini TTS |
| Agent tooling | Model Context Protocol (MCP) server, JSON-schema tool registry |
| Frontend | Plain HTML, CSS and JavaScript, light and dark themes, no framework |
| Ops | Docker, offline unit tests, LLM-judged eval suite |

## Run it yourself

You need Python 3.11+, Google Chrome, and free API keys from [Google AI Studio](https://aistudio.google.com/apikey) and [Groq](https://console.groq.com/keys).

```bash
git clone https://github.com/Nihar335/AIRA-Autonomous-AI-Sales-Voice-Agent.git
cd AIRA-Autonomous-AI-Sales-Voice-Agent/aria-voice-agent
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt        # macOS/Linux: .venv/bin/pip
copy .env.example .env                                # macOS/Linux: cp; then paste your keys into .env
.venv\Scripts\python -m uvicorn main:app --reload
```

Open **http://localhost:8000** in Chrome:

- **Customer** (`/#customer`): press **Start call**, allow the microphone and talk. A live summary builds beside the chat.
- **Admin** (`/#admin`): sign in with Google or `ADMIN_PASSWORD` from `.env` to get the **Live call** cockpit, **Sales** dashboard, **Knowledge** uploads, **Quality** (traces, evals, guardrails, audit log) and **Users**.

On Windows you can also double-click [`Start Aira.bat`](Start%20Aira.bat) once the setup above is done. With Docker: `docker build -t aira aria-voice-agent` then `docker run -p 8000:8000 --env-file aria-voice-agent/.env aira`.

### Try this conversation

1. "Hi, I run a dental clinic in Jayanagar. We miss a lot of calls after 7 pm."
2. "How much would this cost?" (price from the documents, with its source)
3. "Thoda mehenga lag raha hai, discount milega?" (Hinglish and an objection)
4. "Okay, book a demo tomorrow at 3." (she asks the call-script questions first, then books)
5. "What's the capital of France?" (she won't guess)
6. End the call to see the summary, then call again with the same number: "welcome back".

### Tests and evals

```bash
.venv\Scripts\python -m unittest discover tests    # 64 offline tests: guardrails, router, RBAC, tools, voice
.venv\Scripts\python evals/run.py                   # golden conversations against the real models
.venv\Scripts\python mcp_server.py                  # AIRA's tools over MCP (e.g. for Claude Desktop)
```

## Repository layout

```
aria-voice-agent/        the application
  main.py                FastAPI server: API and the web page
  agent.py               call sessions and memory; each turn runs through layers/pipeline.py
  layers/                pipeline, prompts, guardrails, router, cache, RBAC, observability
  llm.py  rag.py  tools.py  crm.py  analysis.py  stt.py  tts.py
  frontend/              the single-page app (customer call, admin console, customer portal)
  knowledge_base/        public documents AIRA answers from (sample pricing)
  evals/  tests/         golden conversations and offline unit tests
  docs/                  architecture, scaling, security and costs
  scripts/build_pages.py builds the online demo into docs/
docs/                    the online preview, served by GitHub Pages (generated, don't edit)
deploy/huggingface/      the live app's Hugging Face Space files
learn/                   build notes, stage by stage, and the project guide
voice_samples/           voice comparisons used to pick AIRA's voices
Aira_Presentation_Nihar_Kanakam.pptx   project presentation
```

## Documentation

- [Architecture and end-to-end workflow](aria-voice-agent/docs/ARCHITECTURE.md)
- [Scaling, security and costs](aria-voice-agent/docs/SCALING_SECURITY_COSTS.md)
- [One-page project report](aria-voice-agent/REPORT.md)
- [Demo runbook](aria-voice-agent/DEMO_RUNBOOK.md)
- [Detailed app README](aria-voice-agent/README.md) (configuration, knowledge admin, customer portal)

> Prices in `knowledge_base/` are sample prices for this demo, not real pricing.

---

<div align="center">

Built by **[Nihar Kanakam](https://github.com/Nihar335)** · [Live app](https://nihar335-aira.hf.space/#customer) · [Sample call](https://nihar335.github.io/AIRA-Autonomous-AI-Sales-Voice-Agent/)

</div>
