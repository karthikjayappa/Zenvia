from uuid import UUID, uuid4

from flask import Blueprint, current_app, g, jsonify, request

from auth import login_required
from services.chatbot_providers import ChatbotProviderError
from services.chatbot_service import (
    ChatbotRateLimited,
    clear_conversation,
    get_conversation_history,
    process_message,
)

chatbot_bp = Blueprint("chatbot", __name__)


@chatbot_bp.post("/api/chatbot")
@chatbot_bp.post("/api/chatbot/message")
@login_required
def post_chatbot_message():
    max_length = current_app.config["CHATBOT_MAX_MESSAGE_LENGTH"]
    if request.content_length and request.content_length > max_length * 4 + 2048:
        return jsonify({"error": "The request is too large."}), 413
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400

    message = data.get("message")
    if not isinstance(message, str) or not message.strip():
        return jsonify({"error": "Enter a message before sending."}), 400
    message = message.strip()
    if len(message) > max_length:
        return jsonify(
            {"error": f"Messages must be {max_length} characters or fewer."}
        ), 400

    conversation_id = data.get("conversation_id")
    if request.path == "/api/chatbot" and conversation_id is None:
        conversation_id = str(uuid4())
    conversation_id = _normalize_conversation_id(conversation_id)
    if conversation_id is None:
        return jsonify({"error": "A valid conversation ID is required."}), 400

    try:
        result = process_message(
            user_id=g.user_id,
            conversation_id=conversation_id,
            message=message,
            config=current_app.config,
            rate_limiter=current_app.extensions["chatbot_rate_limiter"],
        )
    except ValueError as error:
        return jsonify({"error": str(error)}), 400
    except ChatbotRateLimited as error:
        response = jsonify({"error": error.public_message})
        response.status_code = error.status_code
        response.headers["Retry-After"] = str(
            current_app.config["CHATBOT_RATE_WINDOW_SECONDS"]
        )
        return response
    except ChatbotProviderError as error:
        cause = error.__cause__
        current_app.logger.warning(
            "Chatbot provider failed (provider=%s, error=%s, cause=%s, status=%s)",
            current_app.config.get("CHATBOT_PROVIDER", "unknown"),
            type(error).__name__,
            type(cause).__name__ if cause else "none",
            error.status_code,
        )
        return jsonify({"error": error.public_message}), error.status_code

    return jsonify({"conversation_id": conversation_id, **result})


@chatbot_bp.get("/api/chatbot/history")
@login_required
def get_chatbot_history():
    conversation_id = _normalize_conversation_id(
        request.args.get("conversation_id")
    )
    if conversation_id is None:
        return jsonify({"error": "A valid conversation ID is required."}), 400
    return jsonify(
        {
            "conversation_id": conversation_id,
            "messages": get_conversation_history(
                g.user_id,
                conversation_id,
                current_app.config,
            ),
            "retention_hours": current_app.config["CHATBOT_RETENTION_HOURS"],
            "max_messages": current_app.config["CHATBOT_MAX_CONTEXT_MESSAGES"],
        }
    )


@chatbot_bp.delete("/api/chatbot/history")
@login_required
def delete_chatbot_history():
    conversation_id = _normalize_conversation_id(
        request.args.get("conversation_id")
    )
    if conversation_id is None:
        return jsonify({"error": "A valid conversation ID is required."}), 400
    deleted = clear_conversation(g.user_id, conversation_id)
    return jsonify({"conversation_id": conversation_id, "deleted": deleted})


def _normalize_conversation_id(value):
    if not isinstance(value, str):
        return None
    try:
        return str(UUID(value))
    except ValueError:
        return None
