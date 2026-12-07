from flask import Blueprint, g, jsonify, request

from auth import login_required
from services.focus_service import (
    SESSION_DURATIONS,
    FocusStateError,
    cancel_session,
    complete_session,
    get_active_session,
    get_focus_summary,
    get_session_history,
    pause_session,
    resume_session,
    start_session,
)

focus_bp = Blueprint("focus", __name__)


@focus_bp.get("/api/focus")
@login_required
def focus():
    return jsonify({"message": "Take a slow breath in, then gently breathe out."})


@focus_bp.post("/api/focus/start")
@login_required
def start_focus():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400
    session_type = data.get("session_type")
    if not isinstance(session_type, str) or session_type not in SESSION_DURATIONS:
        return jsonify(
            {"error": "Session type must be focus, short_break, or long_break."}
        ), 400

    duration = data.get("duration_minutes")
    if duration is not None and (
        type(duration) is not int or duration != SESSION_DURATIONS[session_type]
    ):
        return jsonify({"error": "Duration does not match the selected session type."}), 400

    session = start_session(g.user_id, session_type)
    if session is None:
        return jsonify(
            {
                "error": "An active focus session already exists.",
                "session": get_active_session(g.user_id),
            }
        ), 409
    return jsonify({"session": session}), 201


@focus_bp.get("/api/focus/active")
@login_required
def active_focus():
    return jsonify({"session": get_active_session(g.user_id)})


@focus_bp.get("/api/focus/history")
@login_required
def focus_history():
    raw_limit = request.args.get("limit")
    if raw_limit is None:
        limit = 20
    else:
        try:
            limit = int(raw_limit)
        except ValueError:
            return jsonify({"error": "Limit must be an integer from 1 to 50."}), 400
        if not 1 <= limit <= 50:
            return jsonify({"error": "Limit must be an integer from 1 to 50."}), 400
    return jsonify({"sessions": get_session_history(g.user_id, limit)})


@focus_bp.get("/api/focus/summary")
@login_required
def focus_summary():
    timezone_name = request.headers.get("X-Timezone", "UTC")
    return jsonify({"summary": get_focus_summary(g.user_id, timezone_name)})


@focus_bp.post("/api/focus/sessions/<int:session_id>/pause")
@login_required
def pause_focus(session_id):
    return _transition(pause_session, session_id)


@focus_bp.post("/api/focus/sessions/<int:session_id>/resume")
@login_required
def resume_focus(session_id):
    return _transition(resume_session, session_id)


@focus_bp.post("/api/focus/sessions/<int:session_id>/complete")
@login_required
def complete_focus(session_id):
    return _transition(complete_session, session_id)


@focus_bp.post("/api/focus/sessions/<int:session_id>/cancel")
@login_required
def cancel_focus(session_id):
    return _transition(cancel_session, session_id)


def _transition(action, session_id):
    try:
        session = action(session_id, g.user_id)
    except FocusStateError as error:
        return jsonify({"error": str(error)}), error.status_code
    if session is None:
        return jsonify({"error": "Focus session not found."}), 404
    return jsonify({"session": session})
