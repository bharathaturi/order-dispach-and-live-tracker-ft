# Tomato — React Dispatch & Live Tracking UI

Interactive React 19 + Vite frontend connected directly to the Java 21 / Spring Boot **Tomato Order Dispatch & Live Tracking Backend**.

## Features
- **One-Click Live Sandbox** (`POST /api/eval/actors` + demo `ADMIN` signup) **or Manual JWT Auth** (`POST /api/auth/login`, `POST /api/auth/register`).
- **Customer View:** Browse real restaurants (`GET /api/restaurants`), place orders with `Idempotency-Key` + test idempotent retries, sign & send mock payment webhooks (`POST /api/payments/webhook` using Web Crypto HMAC-SHA256 + duplicate replay), stream real-time **SSE tracking** (`GET /api/orders/:id/track`) with live updating **ETA** on an interactive **Leaflet** map, and ask **Grounded AI Support** (`POST /api/support/ask`) with expandable live DB tool-call traces.
- **Kitchen (Restaurant) View:** Live order queue, payment gating visibility (triggers real `409 PAYMENT_REQUIRED` if clicked before payment), `ACCEPTED` → `READY` transitions triggering async queue dispatch, and cancellations.
- **Rider View:** Online/offline status (60s rule), capacity meter (`active_load / capacity`), incoming dispatch offers with live 30s countdown (`Accept` / `Decline`), click-on-map GPS ping ingestion (`POST /api/riders/:id/location`), **Auto-Drive & Ping** mode that animates rider movement live into the Customer SSE map, and `PICKED_UP` → `DELIVERED` transitions.
- **Ops Map (Admin) View:** Live city fleet map (`GET /api/riders`), active/delayed KPIs, AI delay-reason breakdown (`GET /api/ops/delays`), and direct link to backend Swagger `/docs`.

## Running Locally

### 1. Start the Backend (Port 8080)
In `C:\PROJECTS\PROJECTS\order dispatch and live tracking`:
```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'
mvn spring-boot:run
```

### 2. Start the Frontend (Port 5173)
In `C:\PROJECTS\PROJECTS\order dispach and live tracker-ft`:
```powershell
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api`, `/actuator`, `/v3`, and `/docs` to `http://localhost:8080` automatically.

## Connecting to a Deployed Backend
Click the **status pill / gear icon** in the top-right header to set a custom API URL and webhook secret at runtime, or set `VITE_API_BASE_URL` in `.env` before `npm run build` for a static deployment.

## Free Cloud Deployment (Render)

This repository includes a Render Blueprint at [`render.yaml`](render.yaml). Push the repository to GitHub, create a new Static Site Blueprint in Render from this repository, and set `VITE_API_BASE_URL` to the HTTPS URL of the deployed backend (for example, `https://tomato-dispatch-backend.onrender.com`).

The frontend's payment flow is a **demo webhook simulator**. Its default signing key is public in the browser bundle; do not use it with real payments or real customer data. The backend's `/api/eval/actors` endpoint is enabled in the demo deployment so the Quick Sandbox works.

Render's free backend services spin down after inactivity and can take about a minute to wake. Neon Free also suspends idle database compute after five minutes. The first request after idle can therefore be slow; free hosting cannot guarantee uninterrupted, always-on service.
