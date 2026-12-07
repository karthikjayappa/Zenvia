from flask import Blueprint, jsonify

focus_bp = Blueprint("focus", __name__)


@focus_bp.get("/api/focus")
def focus():
    return jsonify({"message": "Take a slow breath in, then gently breathe out."})
