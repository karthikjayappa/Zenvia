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
`user_id` foreign keys to existing task and mood tables. It also adds optional
task due dates, priorities, and completion fields. Existing records stay intact;
fields without historical values remain unset, and unassigned records are not
visible to newly registered accounts.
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

Run frontend API tests from `frontend/`:

```bash
npm test
```

## Included

- Responsive React app with personalized dashboard, tasks, focus, mood tracking, chatbot, accessibility, progress, login, and registration routes.
- Session-based student registration, login, logout, and current-user APIs.
- Cookie-authenticated, CSRF-protected task, mood, dashboard, focus, chatbot, and progress APIs.
- `GET /api/dashboard` returns the authenticated student's task counts, due-today tasks, latest and recent mood labels, weekly task progress, and a seven-day completion series. Mood reflection notes are excluded.
- Task APIs: `GET /api/tasks`, `POST /api/tasks`, `GET /api/tasks/<id>`, `PUT /api/tasks/<id>`, `DELETE /api/tasks/<id>`, and `PATCH /api/tasks/<id>` (`completed` boolean). Tasks support a title, optional description and due date, priority, and status; status is derived from the existing completion field to avoid duplicate state.
- The Tasks page supports title search, status and priority filters, due-date and creation-date sorting, editing, completion toggling, and deletion. Task mutations update dashboard counts and due-today items from the same database records.
- Mood APIs: `GET /api/moods` and `POST /api/moods`.
- Auth APIs: `GET /api/auth/csrf`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me`.
- Other APIs: `GET /api/health`, `GET /api/focus`, `POST /api/chatbot`, and `GET /api/progress`.
- Weekly progress percentages use task statuses that are recorded; legacy tasks with no historical status remain untracked and are reported separately. The weekly chart uses real completion timestamps and the student's browser timezone.
- Focus-session tracking is not implemented yet, so the dashboard explicitly reports it as unavailable instead of displaying invented time.
- The chatbot remains a placeholder; it does not connect to an AI service.
- `frontend/src/components/` contains the shared navbar, sidebar, dashboard card, and footer. Shared styles are in `frontend/src/styles/`.
