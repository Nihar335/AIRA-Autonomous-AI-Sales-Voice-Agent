"""Hugging Face Space entry point for AIRA (free "Gradio" Space type).

The Space holds only this file, requirements.txt and README.md. On start it downloads the
app from GitHub and runs the same FastAPI server as `uvicorn main:app`, on the Space's port.
Gradio itself is not used. API keys come from the Space's secrets, never from files.
To pick up new commits from GitHub: restart the Space (Settings > Restart this Space).
"""
import os
import subprocess
import sys
from pathlib import Path

# Free Spaces run on "ZeroGPU" hardware, which stops an app that reports no GPU function at
# startup. AIRA needs no GPU (its models are cloud APIs), so a placeholder is declared and never
# called, and HF's ZeroGPUMiddleware reports it when the server starts. `spaces` must be
# imported before anything else.
try:
    import spaces
    from spaces.zero import ZeroGPUMiddleware

    @spaces.GPU
    def _gpu_placeholder():
        return None
except ImportError:      # not on a Space (local run, Docker host)
    ZeroGPUMiddleware = None

REPO = "https://github.com/Nihar335/AIRA-Autonomous-AI-Sales-Voice-Agent.git"
CHECKOUT = Path.home() / "aira"
APP_DIR = CHECKOUT / "aria-voice-agent"

if CHECKOUT.exists():
    subprocess.run(["git", "-C", str(CHECKOUT), "pull", "--ff-only", "-q"], check=False)
else:
    subprocess.run(["git", "clone", "--depth", "1", "-q", REPO, str(CHECKOUT)], check=True)

os.chdir(APP_DIR)
sys.path.insert(0, str(APP_DIR))

import uvicorn  # noqa: E402
from main import app as aira_app  # noqa: E402

app = ZeroGPUMiddleware(aira_app) if ZeroGPUMiddleware else aira_app

if __name__ == "__main__":
    # proxy_headers: behind the Spaces proxy, rate limits must see each caller's own IP.
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "7860")),
                proxy_headers=True, forwarded_allow_ips="*")
