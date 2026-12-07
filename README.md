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
export FLASK_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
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
On first startup, the app safely creates the users table and adds nullable
`user_id` foreign keys to existing task and mood tables. Existing records stay
intact and unassigned; they are not visible to newly registered accounts.
Set a stable `FLASK_SECRET_KEY` in the environment for development sessions to
survive restarts. In production, also set `SESSION_COOKIE_SECURE=true` and
`FRONTEND_ORIGINS` to the exact trusted frontend origin(s). For a frontend hosted
on a different site, set `SESSION_COOKIE_SAMESITE=None` as well; this setting
requires secure cookies. Enable Flask's development server only with
`FLASK_DEBUG=true` while developing.

Run backend workflow tests from `backend/`:

```bash
.venv/bin/python -m unittest discover -s tests
```

## Included

- Responsive React app with routes for dashboard, tasks, focus, mood tracking, chatbot, accessibility, progress, login, and registration.
- Session-based student registration, login, logout, and current-user APIs.
- Cookie-authenticated, CSRF-protected task, mood, dashboard, focus, chatbot, and progress APIs.
- API endpoints include `GET /api/health`, `GET /api/auth/csrf`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `/api/tasks`, `/api/moods`, `/api/dashboard`, `/api/focus`, `/api/chatbot`, and `/api/progress`.
- The chatbot remains a placeholder; it does not connect to an AI service.
- `frontend/src/components/` contains the shared navbar, sidebar, dashboard card, and footer. Shared styles are in `frontend/src/styles/`.
