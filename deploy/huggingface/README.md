---
title: AIRA Autonomous AI Sales Voice Agent
emoji: 🎙️
colorFrom: yellow
colorTo: blue
sdk: docker
app_port: 7860
pinned: true
short_description: AI sales voice agent in 5 Indian languages
---

# AIRA: Autonomous AI Sales Voice Agent

The live AIRA server. Open the app, press **Start call**, allow the microphone and talk.

Code, architecture and setup: https://github.com/Nihar335/AIRA-Autonomous-AI-Sales-Voice-Agent

## Running this Space

This Space holds only `Dockerfile` and this README; the image clones the app from GitHub
(source of these two files: `deploy/huggingface/` in that repository).

Secrets (Settings > Variables and secrets):

| Secret | Needed | What |
|---|---|---|
| `GROQ_API_KEY` | yes | LLM and English/Hindi speech-to-text |
| `GEMINI_API_KEY` | yes | backup LLM, search embeddings, Telugu/Kannada/Hinglish speech-to-text |
| `OPENROUTER_API_KEY` | optional | another backup LLM |
| `ADMIN_PASSWORD` | yes | admin console password; use a new, strong one |

Variables: `LLM_PROVIDER=groq`.

To update after pushing to GitHub: Settings > **Factory rebuild**.
Free Spaces sleep after 48 hours without visitors and wake on the next visit (about a minute).
Their disk is not kept: calls, leads and bookings reset when the Space restarts.
