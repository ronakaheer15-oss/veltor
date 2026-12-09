# Deploying AI Executive Boardroom on Render / Koyeb (Free PaaS)

Because free PaaS containers spin down after ~15 minutes of inactivity and use an ephemeral filesystem, follow these 3 steps so your **CEO, CFO, CMO, COO, CTO** orchestrator and Telegram bots stay alive and never lose data:

## 1. Create a Free Persistent Database (Supabase)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run:
   ```sql
   create table if not exists board_state (
     id text primary key,
     data jsonb not null,
     updated_at timestamptz default now()
   );
   ```
3. Copy your **Project URL** (`SUPABASE_URL`) and **service_role key** (`SUPABASE_SERVICE_ROLE_KEY`) from **Project Settings → API**.

*(Alternatively, you can use **Upstash Redis** free tier by setting `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.)*

## 2. Deploy to Render or Koyeb
- **Render:** Push this repo to GitHub and connect it on [render.com](https://render.com) (it will auto-detect `render.yaml`).
- **Koyeb:** Push to GitHub and deploy on [koyeb.com](https://koyeb.com) using the included `Dockerfile` (port `3000`, health check `/api/health`).
- Add these environment variables in Render/Koyeb:
  - `GEMINI_API_KEY`
  - `COMPOSIO_API_KEY`
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`

## 3. Keep the Container Awake (Free Uptime Pinger)
1. Sign up free at [uptimerobot.com](https://uptimerobot.com) or [cron-job.org](https://cron-job.org).
2. Create an HTTP(s) monitor pinging `https://<your-app-url>/api/health` every **5 minutes**.
   - This keeps the container warm so Telegram long-polling never pauses.
