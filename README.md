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

Open the local URL printed by Vite. Its development server proxies `/api` requests to Flask at `http://127.0.0.1:5000`. If port 5000 is already in use, run Flask with `FLASK_PORT=5001 python app.py` and Vite with `VITE_API_PROXY_TARGET=http://127.0.0.1:5001 npm run dev -- --port 5174`.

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
- The Mood Tracker offers five self-reported mood choices, optional private reflections, a seven-day calendar, and Chart.js check-in distribution based on the student's own database records. Multiple check-ins per day remain supported; reflections are not included in dashboard mood summaries.
- Focus APIs: `POST /api/focus/start`, `GET /api/focus/active`, `GET /api/focus/history`, `GET /api/focus/summary`, plus owner-scoped pause, resume, complete, and cancel actions under `/api/focus/sessions/<id>/`.
- Focus sessions use fixed 25-minute focus, 5-minute short-break, and 15-minute long-break modes. Running deadlines and paused remaining time persist across refreshes; a session is counted only after its timer expires and the student confirms completion.
- Focus Mode also includes optional client-only Calm Breathing (4-second inhale, 6-second exhale) and Box Breathing (four 4-second stages), with 1-, 2-, and 5-minute durations. Breathing progress is not persisted or included in focus totals; the interface offers regular breaks, breathing, or skipping after focus, and a next-focus option after breaks.
- Auth APIs: `GET /api/auth/csrf`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me`.
- Other APIs: `GET /api/health`, `GET /api/focus` (legacy breathing message), `POST /api/chatbot/message` (legacy alias `POST /api/chatbot`), `GET`/`DELETE /api/chatbot/history`, and authenticated `GET /api/progress?period=7d|30d|all`. Progress returns user-scoped task status totals, completed focus-session time, self-reported mood counts without reflection notes, timezone-aware activity buckets, and recent activity. Tasks without a recorded status are reported separately.
- Weekly progress percentages use task statuses that are recorded; legacy tasks with no historical status remain untracked and are reported separately. The weekly chart uses real completion timestamps and the student's browser timezone.
- The chatbot uses a replaceable provider interface with Ollama as the current local provider. Configure `CHATBOT_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://127.0.0.1:11434`, and `OLLAMA_MODEL=qwen3.5:2b` (the default). Ollama generation defaults are configurable with `OLLAMA_NUM_CTX=2048`, `OLLAMA_NUM_PREDICT=256`, `OLLAMA_TEMPERATURE=0.7`, and `OLLAMA_KEEP_ALIVE=5m`; `CHATBOT_TIMEOUT_SECONDS` defaults to 120 seconds and `CHATBOT_QUEUE_TIMEOUT_SECONDS` to 20 seconds. The provider sends Ollama's `keep_alive` option so its model stays resident between requests; a process-wide single-request gate prevents concurrent model calls from competing for memory. Start Ollama with `ollama serve` and install the model with `ollama pull qwen3.5:2b`. The API checks that the configured model is installed and returns a visible error rather than a fabricated answer if Ollama or the model is unavailable.
- Chatbot conversations require authentication, are isolated by student and conversation UUID, and retain at most 12 messages for 24 hours by default (`CHATBOT_MAX_CONTEXT_MESSAGES` and `CHATBOT_RETENTION_HOURS`). Requests from the React chat use authenticated Server-Sent Events over `fetch` to display streamed Ollama tokens and can be stopped; the legacy non-streaming JSON message API remains available. The model context includes only the latest relevant history that fits a conservative character-based estimate of `OLLAMA_NUM_CTX`. Expired messages are purged at startup or on the next chatbot request; students can also clear the current conversation immediately. The chatbot does not access mood records or reflections. Sharing a mood is optional and inserts only a selected mood label into the editable draft.
- Study Reader is available at `/study-reader`; it privately stores authenticated students' PDFs and persists page progress, annotations, notes, and bookmarks. Accessibility preferences are saved per student via `GET`/`PATCH /api/accessibility/preferences` and can be changed from the Study Reader. Read-aloud uses the browser Web Speech API and is cancelled on route changes. Browsers without speech synthesis retain accessible text. Text simplification is a separate, explicit request to the configured local Ollama provider and is not added to chatbot history.
- Compare installed Ollama models with identical prompts using `cd backend && .venv/bin/python scripts/benchmark_ollama.py --previous-model llama3:latest --new-model qwen3.5:2b`. The script reports time-to-first-content-token, total generation time, available Ollama model-memory measurements, responses for manual quality review, and errors; it does not download models or claim quality improvements.
- Student conversation quality cases are in `backend/tests/data/chatbot_quality_cases.json`. Compare the previous and current prompts on the same installed model and dataset with `cd backend && .venv/bin/python scripts/evaluate_chatbot_prompt.py --model qwen3.5:2b --output /tmp/zenvia-prompt-evaluation.json`. Use `--limit 5` for a short smoke evaluation. The report includes both responses, per-case expectations, and latency; quality dimensions remain manual rubric reviews rather than fabricated automatic scores.
- Chatbot safety uses deterministic contextual signal checks before model calls and a separate model safety classification for other messages; direct crisis signals bypass generation and receive a supportive emergency-oriented response. These automated checks can miss or misclassify messages and are not an emergency service or clinical assessment. No location-specific hotline numbers are shown because the app has no verified location source; immediate-danger guidance points to local emergency services or the nearest emergency department. Normal chatbot messages are limited to 2,000 characters and 10 requests per minute by default (`CHATBOT_MAX_MESSAGE_LENGTH`, `CHATBOT_RATE_LIMIT`, `CHATBOT_RATE_WINDOW_SECONDS`); the in-memory rate limiter is per application process and should be replaced with a shared limiter for multi-worker deployments.
- `frontend/src/components/` contains the shared navbar, sidebar, dashboard card, and footer. Shared styles are in `frontend/src/styles/`.
