---
title: Smart Home Butler Portal
emoji: 🏠
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# Smart Home Butler Portal

Full-stack FastAPI + WebSocket + MQTT Smart Home dashboard compatible with ESP32-S3 (`sketch2.ino` v8.1) and custom manually declared MAC devices.

- **Demo homeowner account:** `owner` / `smarthome123` (Primary MAC `28:84:85:50:B3:48`)
- **Features:** Unique username + unique MAC registration, Your Home / New Home workspaces, manual MAC + MQTT topic + JSON field builder, and 17 analytical & control widgets.
- **Persistent Cloud Database:** Set `DATABASE_URL` (PostgreSQL from Neon or Supabase Session Pooler) in Space Secrets to preserve accounts and telemetry across Space rebuilds.
