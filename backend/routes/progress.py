from flask import Blueprint, jsonify

from services.progress_service import get_progress

progress_bp = Blueprint("progress", __name__)


@progress_bp.get("/api/progress")
def progress():
    return jsonify(get_progress())
