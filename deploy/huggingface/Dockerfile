# Hugging Face Space (Docker SDK) that runs the full AIRA server.
# The Space holds only this file and README.md: the image clones the app from GitHub,
# so after pushing to GitHub, use "Factory rebuild" in the Space settings to update it.
# API keys are Space secrets (Settings > Variables and secrets), never part of the image.
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*

# Spaces run the container as user 1000; the app writes its SQLite files under data/.
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH PYTHONUNBUFFERED=1
WORKDIR /home/user

RUN git clone --depth 1 https://github.com/Nihar335/AIRA-Autonomous-AI-Sales-Voice-Agent.git repo
WORKDIR /home/user/repo/aria-voice-agent
RUN pip install --no-cache-dir --user -r requirements.txt

EXPOSE 7860
# --proxy-headers: behind the Spaces proxy, rate limits must see each caller's own IP.
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860", "--proxy-headers", "--forwarded-allow-ips", "*"]
