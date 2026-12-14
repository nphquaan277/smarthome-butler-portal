# Public Deployment Guide — Smart Home Butler Portal

This FastAPI + WebSocket full-stack application runs locally right away with SQLite and deploys directly to a public HTTPS URL (`https://<your-app>.onrender.com`) using **Render.com** (or any Docker host).

## 1. Run Locally (LAN & This PC)

```powershell
cd D:\VNU-HCMUS\htn_iot\Living_room\smarthome_webapp
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
```

- Open `http://127.0.0.1:8000` on this PC, or `http://<YOUR_PC_LAN_IP>:8000` from phones on the same Wi-Fi network.
- Pre-seeded homeowner account: `owner` / `smarthome123` (Primary MAC `28:84:85:50:B3:48`).

## 2. Publish to a Free Public HTTPS Link (Render.com + GitHub)

1. **Create a GitHub repository** containing only `smarthome_webapp/` (or set Root Directory to `smarthome_webapp` in Render).
2. **Optional Cloud PostgreSQL (recommended so accounts and telemetry persist across Render restarts):**
   - Create a free database on [Supabase](https://supabase.com/) or [Neon](https://neon.tech/).
   - Copy its `postgresql://...` connection string.
3. **Deploy on Render.com:**
   - Sign in to [Render](https://render.com/) -> **New +** -> **Blueprint** (auto-reads `render.yaml`) or **Web Service**.
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Environment Variables:**
     - `SECRET_KEY`: any long random string (auto-generated if using `render.yaml`).
     - `DATABASE_URL`: your Supabase/Neon `postgresql://...` URL (if omitted, falls back to SQLite `data/smarthome.db`, which resets whenever the free Render container sleeps/rebuilds).
4. **Share the Public URL:** Render gives you `https://smarthome-butler-portal.onrender.com` with automatic HTTPS and WebSockets (`wss://`). Anyone can register their own account with their unique MAC or log in remotely.

## 3. Broker Security Recommendation for Public Access

Your current firmware ([sketch2.ino](../sketch2/sketch2.ino)) uses public `broker.hivemq.com:1883` without credentials. Before sharing the public web link widely:
- Create a free private cluster on **HiveMQ Cloud** (`8883` TLS + username/password), OR
- Add a unique random suffix to `BASE` in `sketch2.ino` and update the MAC topic inside the dashboard's **Add / Manage MAC** dialog.
