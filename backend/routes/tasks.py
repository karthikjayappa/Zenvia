from flask import Blueprint, g, jsonify, request

from auth import login_required
from services.task_service import add_task, list_tasks

tasks_bp = Blueprint("tasks", __name__)


@tasks_bp.get("/api/tasks")
@login_required
def get_tasks():
    return jsonify({"tasks": list_tasks(g.user_id)})


@tasks_bp.post("/api/tasks")
@login_required
def post_task():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400
    title = data.get("title")
    if not isinstance(title, str) or not title.strip() or len(title.strip()) > 200:
        return jsonify({"error": "Title must be between 1 and 200 characters."}), 400
    return jsonify({"task": add_task(title.strip(), g.user_id)}), 201
