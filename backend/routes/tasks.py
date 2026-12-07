from datetime import date

from flask import Blueprint, g, jsonify, request

from auth import login_required
from services.task_service import (
    add_task,
    delete_task,
    get_task,
    list_tasks,
    set_task_completed,
    update_task,
)

tasks_bp = Blueprint("tasks", __name__)


@tasks_bp.get("/api/tasks")
@login_required
def get_tasks():
    return jsonify({"tasks": list_tasks(g.user_id)})


@tasks_bp.get("/api/tasks/<int:task_id>")
@login_required
def get_task_details(task_id):
    task = get_task(task_id, g.user_id)
    if task is None:
        return jsonify({"error": "Task not found."}), 404
    return jsonify({"task": task})


@tasks_bp.post("/api/tasks")
@login_required
def post_task():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400
    fields, error = _validated_fields(data)
    if error:
        return jsonify({"error": error}), 400
    status, error = _validated_status(data, default="pending")
    if error:
        return jsonify({"error": error}), 400

    task = add_task(
        fields["title"],
        g.user_id,
        fields["description"],
        fields["due_date"],
        fields["priority"],
        status,
    )
    return jsonify({"task": task}), 201


@tasks_bp.put("/api/tasks/<int:task_id>")
@login_required
def put_task(task_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400
    fields, error = _validated_fields(data)
    if error:
        return jsonify({"error": error}), 400

    status, error = _validated_status(data)
    if error:
        return jsonify({"error": error}), 400

    task = update_task(
        task_id,
        g.user_id,
        fields["title"],
        fields["description"],
        fields["due_date"],
        fields["priority"],
        status,
    )
    if task is None:
        return jsonify({"error": "Task not found."}), 404
    return jsonify({"task": task})


@tasks_bp.delete("/api/tasks/<int:task_id>")
@login_required
def remove_task(task_id):
    if not delete_task(task_id, g.user_id):
        return jsonify({"error": "Task not found."}), 404
    return jsonify({"message": "Task deleted."})


@tasks_bp.patch("/api/tasks/<int:task_id>")
@login_required
def patch_task(task_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get("completed"), bool):
        return jsonify({"error": "A completed boolean is required."}), 400

    task = set_task_completed(task_id, g.user_id, data["completed"])
    if task is None:
        return jsonify({"error": "Task not found."}), 404
    return jsonify({"task": task})


def _validated_fields(data):
    title = data.get("title")
    if not isinstance(title, str) or not title.strip() or len(title.strip()) > 200:
        return None, "Title must be between 1 and 200 characters."

    description = data.get("description", "")
    if not isinstance(description, str) or len(description) > 2000:
        return None, "Description must be at most 2000 characters."

    due_date = data.get("due_date")
    if due_date is not None:
        if not isinstance(due_date, str):
            return None, "Due date must use YYYY-MM-DD format."
        try:
            if date.fromisoformat(due_date).isoformat() != due_date:
                raise ValueError
        except ValueError:
            return None, "Due date must use YYYY-MM-DD format."

    priority = data.get("priority", "medium")
    if not isinstance(priority, str) or priority.lower() not in {
        "low",
        "medium",
        "high",
    }:
        return None, "Priority must be low, medium, or high."

    return {
        "title": title.strip(),
        "description": description.strip(),
        "due_date": due_date,
        "priority": priority.lower(),
    }, None


def _validated_status(data, default=None):
    if "status" not in data:
        return default, None
    status = data["status"]
    if not isinstance(status, str) or status.lower() not in {
        "pending",
        "completed",
    }:
        return None, "Status must be pending or completed."
    return status.lower(), None
