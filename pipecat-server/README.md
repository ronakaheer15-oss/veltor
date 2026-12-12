# Pipecat Free WebRTC Voice Sidecar

Runs your executive voice calls using **Pipecat** (`pipecat-ai/pipecat`) + **Daily WebRTC** (free tier: 10,000 mins/month) + your **STT** (Deepgram) and **TTS** (Cartesia) keys—zero telecom fees and zero Gemini STT/TTS quota usage.

## Deploy on Render / Koyeb
1. Create a new **Web Service** pointing to this repo with Root Directory `pipecat-server` (Docker runtime).
2. Add environment variables:
   - `DAILY_API_KEY` (from [dashboard.daily.co](https://dashboard.daily.co))
   - `STT_API_KEY` (Deepgram free tier key)
   - `TTS_API_KEY` (Cartesia free tier key)
   - `BOARDROOM_URL` (your main Render Boardroom URL, e.g. `https://veltor.onrender.com`)
3. Copy the Pipecat service URL into your Boardroom **Settings → Pipecat Server URL**.
