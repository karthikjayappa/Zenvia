# Zenvia

A starter wellness app with a React/Vite frontend and Flask + SQLite API.

## Requirements

- Node.js 18+
- Python 3.9+

## Run locally

In one terminal, start the API:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

In a second terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite. Its development server proxies `/api` requests to Flask at `http://127.0.0.1:5000`.

The SQLite database is initialized automatically at `backend/zenvia.db`.

## Included

- Responsive React app with routes for dashboard, tasks, focus, mood tracking, chatbot, accessibility, progress, login, and registration.
- SQLite-backed create/list APIs for tasks and mood check-ins, plus an API health endpoint.
- API endpoints include `/api/tasks`, `/api/moods`, `/api/dashboard`, `/api/focus`, and `/api/progress`.
- Login, registration, and chatbot screens are starter UI only; authentication and AI/chat features are not connected.
- `frontend/src/components/` contains the shared navbar, sidebar, dashboard card, and footer. Shared styles are in `frontend/src/styles/`.
