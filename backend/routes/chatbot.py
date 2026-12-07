from flask import Blueprint, jsonify, request

from auth import login_required
from services.chatbot_service import create_reply

chatbot_bp = Blueprint("chatbot", __name__)


@chatbot_bp.post("/api/chatbot")
@login_required
def chatbot():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get("message"), str):
        return jsonify({"error": "A message is required."}), 400
    return jsonify({"error": create_reply()}), 501
