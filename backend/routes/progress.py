from flask import Blueprint, g, jsonify

from auth import login_required
from services.progress_service import get_progress

progress_bp = Blueprint("progress", __name__)


@progress_bp.get("/api/progress")
@login_required
def progress():
    return jsonify(get_progress(g.user_id))
