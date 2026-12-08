from flask import Blueprint, g, jsonify, request

from auth import login_required
from database import get_connection

accessibility_bp = Blueprint("accessibility", __name__)

DEFAULT_PREFERENCES = {
    "font_size": "normal",
    "high_contrast": False,
    "distraction_free": False,
    "simplified_reading": False,
}
FONT_SIZES = {"small", "normal", "large", "extra-large"}
BOOLEAN_PREFERENCES = {
    "high_contrast",
    "distraction_free",
    "simplified_reading",
}


@accessibility_bp.get("/api/accessibility/preferences")
@login_required
def get_accessibility_preferences():
    with get_connection() as connection:
        row = connection.execute(
            "SELECT font_size, high_contrast, distraction_free, "
            "simplified_reading FROM accessibility_preferences WHERE user_id = ?",
            (g.user_id,),
        ).fetchone()
    return jsonify({"preferences": _serialize_preferences(row)})


@accessibility_bp.patch("/api/accessibility/preferences")
@login_required
def update_accessibility_preferences():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400
    if not data:
        return jsonify({"error": "Choose at least one preference to update."}), 400
    if set(data) - ({"font_size"} | BOOLEAN_PREFERENCES):
        return jsonify({"error": "One or more preference fields are invalid."}), 400
    if "font_size" in data and (
        not isinstance(data["font_size"], str)
        or data["font_size"] not in FONT_SIZES
    ):
        return jsonify({"error": "Choose a supported font size."}), 400
    if any(type(data[key]) is not bool for key in data if key in BOOLEAN_PREFERENCES):
        return jsonify({"error": "Display preferences must be true or false."}), 400

    with get_connection() as connection:
        row = connection.execute(
            "SELECT font_size, high_contrast, distraction_free, "
            "simplified_reading FROM accessibility_preferences WHERE user_id = ?",
            (g.user_id,),
        ).fetchone()
        preferences = _serialize_preferences(row)
        preferences.update(data)
        connection.execute(
            """
            INSERT INTO accessibility_preferences (
                user_id, font_size, high_contrast, distraction_free,
                simplified_reading, updated_at
            ) VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%f', 'now'))
            ON CONFLICT(user_id) DO UPDATE SET
                font_size = excluded.font_size,
                high_contrast = excluded.high_contrast,
                distraction_free = excluded.distraction_free,
                simplified_reading = excluded.simplified_reading,
                updated_at = excluded.updated_at
            """,
            (
                g.user_id,
                preferences["font_size"],
                int(preferences["high_contrast"]),
                int(preferences["distraction_free"]),
                int(preferences["simplified_reading"]),
            ),
        )
    return jsonify({"preferences": preferences})


def _serialize_preferences(row):
    if row is None:
        return DEFAULT_PREFERENCES.copy()
    return {
        "font_size": row["font_size"],
        "high_contrast": bool(row["high_contrast"]),
        "distraction_free": bool(row["distraction_free"]),
        "simplified_reading": bool(row["simplified_reading"]),
    }
