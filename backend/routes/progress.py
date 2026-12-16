from flask import Blueprint, g, jsonify, request

from auth import login_required
from services.progress_service import PROGRESS_PERIODS, get_progress

progress_bp = Blueprint("progress", __name__)


@progress_bp.get("/api/progress")
@login_required
def progress():
    period = request.args.get("period", "7d")
    if period not in PROGRESS_PERIODS:
        return jsonify({"error": "Period must be 7d, 30d, or all."}), 400
    timezone_name = request.headers.get("X-Timezone", "UTC")
    return jsonify(get_progress(g.user_id, period, timezone_name))
