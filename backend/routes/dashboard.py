from flask import Blueprint, g, jsonify

from auth import login_required
from services.mood_service import list_moods
from services.task_service import list_tasks

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@dashboard_bp.get("/api/dashboard")
@login_required
def dashboard():
    return jsonify(
        {
            "task_count": len(list_tasks(g.user_id)),
            "mood_checkin_count": len(list_moods(g.user_id)),
        }
    )
