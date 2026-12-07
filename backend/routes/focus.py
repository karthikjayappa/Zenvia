from flask import Blueprint, jsonify

from auth import login_required

focus_bp = Blueprint("focus", __name__)


@focus_bp.get("/api/focus")
@login_required
def focus():
    return jsonify({"message": "Take a slow breath in, then gently breathe out."})
