from flask import Blueprint, g, jsonify, request

from auth import login_required
from services.mood_service import ALLOWED_MOODS, add_mood, list_moods

mood_bp = Blueprint("mood", __name__)


@mood_bp.get("/api/moods")
@login_required
def get_moods():
    return jsonify({"moods": list_moods(g.user_id)})


@mood_bp.post("/api/moods")
@login_required
def post_mood():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400
    mood = data.get("mood")
    note = data.get("note", "")
    if not isinstance(mood, str) or mood not in ALLOWED_MOODS:
        return jsonify({"error": "Choose a valid mood."}), 400
    if not isinstance(note, str) or len(note) > 1000:
        return jsonify({"error": "Note must be 1000 characters or fewer."}), 400
    return jsonify({"mood": add_mood(mood, note.strip(), g.user_id)}), 201
