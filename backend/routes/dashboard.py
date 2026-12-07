from flask import Blueprint, g, jsonify, request, session

from auth import login_required
from services.dashboard_service import get_dashboard

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@dashboard_bp.get("/api/dashboard")
@login_required
def dashboard():
    timezone_name = request.headers.get("X-Timezone", "UTC")
    data = get_dashboard(g.user_id, timezone_name)
    if data is None:
        session.clear()
        return jsonify({"error": "Authentication is required."}), 401
    return jsonify(data)
