import re
import threading
import time
from collections import defaultdict, deque

from database import get_connection
from services.chatbot_providers import (
    ChatbotProviderError,
    create_chat_provider,
)
from services.chatbot_prompts import SYSTEM_INSTRUCTIONS
from services.chatbot_safety import (
    NONE,
    assess_message_safety,
    normalize_provider_risk,
    safety_reply,
)

_CREDENTIAL_PATTERNS = (
    re.compile(
        r"\b(?:password|passwd|passphrase|secret|api[\s_-]?key|"
        r"access[\s_-]?token|refresh[\s_-]?token)\s*[:=]\s*\S+",
        re.IGNORECASE,
    ),
    re.compile(r"\bbearer\s+[A-Za-z0-9._~+/-]+=*", re.IGNORECASE),
    re.compile(
        r"\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|"
        r"xox[baprs]-[A-Za-z0-9-]{16,})\b"
    ),
)

class ChatbotRateLimited(Exception):
    status_code = 429
    public_message = "You’re sending messages too quickly. Wait a moment and try again."


class SlidingWindowRateLimiter:
    def __init__(self):
        self._lock = threading.Lock()
        self._user_requests = defaultdict(deque)

    def allow(self, user_id, limit, window_seconds):
        now = time.monotonic()
        with self._lock:
            requests = self._user_requests[user_id]
            while requests and now - requests[0] >= window_seconds:
                requests.popleft()
            if len(requests) >= limit:
                return False
            requests.append(now)
            if len(self._user_requests) > 1000:
                for existing_user, timestamps in tuple(self._user_requests.items()):
                    if not timestamps or now - timestamps[-1] >= window_seconds:
                        self._user_requests.pop(existing_user, None)
            return True


def contains_credentials(text):
    return any(pattern.search(text) for pattern in _CREDENTIAL_PATTERNS)


def get_conversation_history(user_id, conversation_id, config):
    _purge_expired_messages()
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT id, role, content, created_at FROM chatbot_messages "
            "WHERE user_id = ? AND conversation_id = ? "
            "ORDER BY id DESC LIMIT ?",
            (
                user_id,
                conversation_id,
                config["CHATBOT_MAX_CONTEXT_MESSAGES"],
            ),
        ).fetchall()
    return [
        {
            "id": row["id"],
            "role": row["role"],
            "content": row["content"],
            "created_at": row["created_at"],
        }
        for row in reversed(rows)
    ]


def clear_conversation(user_id, conversation_id):
    with get_connection() as connection:
        cursor = connection.execute(
            "DELETE FROM chatbot_messages "
            "WHERE user_id = ? AND conversation_id = ?",
            (user_id, conversation_id),
        )
    return cursor.rowcount


def process_message(user_id, conversation_id, message, config, rate_limiter):
    provider, context, reply, crisis = _prepare_response(
        user_id, conversation_id, message, config, rate_limiter
    )
    if not crisis:
        reply = provider.generate(context)
        _validate_reply(reply)
    return _finish_turn(
        user_id, conversation_id, message, reply, crisis, config
    )


def process_message_stream(
    user_id, conversation_id, message, config, rate_limiter
):
    provider, context, reply, crisis = _prepare_response(
        user_id, conversation_id, message, config, rate_limiter
    )
    if crisis:
        yield {"event": "token", "data": {"content": reply}}
    else:
        response_parts = []
        for token in provider.stream(context):
            response_parts.append(token)
            reply = "".join(response_parts)
            if len(reply) > 4000:
                raise ChatbotProviderError()
            yield {"event": "token", "data": {"content": token}}
        reply = "".join(response_parts)
        _validate_reply(reply)
    yield {
        "event": "complete",
        "data": _finish_turn(
            user_id, conversation_id, message, reply, crisis, config
        ),
    }


def _prepare_response(user_id, conversation_id, message, config, rate_limiter):
    if contains_credentials(message):
        raise ValueError(
            "Please remove passwords, login tokens, or API keys before sending."
        )

    assessment = assess_message_safety(message)
    if assessment.level != NONE:
        return None, None, safety_reply(assessment.level), True

    if not rate_limiter.allow(
        user_id,
        config["CHATBOT_RATE_LIMIT"],
        config["CHATBOT_RATE_WINDOW_SECONDS"],
    ):
        raise ChatbotRateLimited()

    provider = create_chat_provider(config)
    provider.check_available()
    risk = normalize_provider_risk(provider.classify_safety(message))
    if risk != NONE:
        return None, None, safety_reply(risk), True

    history = get_conversation_history(user_id, conversation_id, config)
    context_limit = config["CHATBOT_MAX_CONTEXT_MESSAGES"]
    previous_limit = max(0, context_limit - 2)
    prior_messages = history[-previous_limit:] if previous_limit else []
    context = _build_context(prior_messages, message, config)
    return provider, context, "", False


def _build_context(prior_messages, message, config):
    history_budget = max(
        0,
        (
            config["OLLAMA_NUM_CTX"]
            - config["OLLAMA_NUM_PREDICT"]
            - 128
        )
        * 4
        - len(SYSTEM_INSTRUCTIONS)
        - len(message),
    )
    selected_messages = []
    for item in reversed(prior_messages):
        if history_budget <= 0:
            break
        content = item["content"]
        if len(content) > history_budget:
            content = content[-history_budget:]
        selected_messages.append({"role": item["role"], "content": content})
        history_budget -= len(content)
        if len(content) < len(item["content"]):
            break
    return [
        {"role": "system", "content": SYSTEM_INSTRUCTIONS},
        *reversed(selected_messages),
        {"role": "user", "content": message},
    ]


def _validate_reply(reply):
    if (
        not isinstance(reply, str)
        or not reply.strip()
        or len(reply) > 4000
        or contains_credentials(reply)
    ):
        raise ChatbotProviderError()


def _finish_turn(user_id, conversation_id, message, reply, crisis, config):
    reply = reply.strip()

    _store_turn(
        user_id,
        conversation_id,
        message,
        reply,
        config["CHATBOT_RETENTION_HOURS"],
        config["CHATBOT_MAX_CONTEXT_MESSAGES"],
    )
    return {
        "reply": reply,
        "crisis": crisis,
        "messages": get_conversation_history(user_id, conversation_id, config),
        "retention_hours": config["CHATBOT_RETENTION_HOURS"],
        "max_messages": config["CHATBOT_MAX_CONTEXT_MESSAGES"],
    }


def _store_turn(
    user_id,
    conversation_id,
    user_message,
    assistant_message,
    retention_hours,
    max_messages,
):
    expiry_modifier = f"+{retention_hours} hours"
    with get_connection() as connection:
        connection.execute(
            "DELETE FROM chatbot_messages WHERE expires_at <= "
            "strftime('%Y-%m-%dT%H:%M:%f', 'now')"
        )
        for role, content in (
            ("user", user_message),
            ("assistant", assistant_message),
        ):
            connection.execute(
                "INSERT INTO chatbot_messages "
                "(user_id, conversation_id, role, content, expires_at) "
                "VALUES (?, ?, ?, ?, "
                "strftime('%Y-%m-%dT%H:%M:%f', 'now', ?))",
                (user_id, conversation_id, role, content, expiry_modifier),
            )
        connection.execute(
            "DELETE FROM chatbot_messages "
            "WHERE user_id = ? AND conversation_id = ? AND id NOT IN ("
            "SELECT id FROM chatbot_messages "
            "WHERE user_id = ? AND conversation_id = ? "
            "ORDER BY id DESC LIMIT ?)",
            (
                user_id,
                conversation_id,
                user_id,
                conversation_id,
                max_messages,
            ),
        )


def _purge_expired_messages():
    with get_connection() as connection:
        connection.execute(
            "DELETE FROM chatbot_messages WHERE expires_at <= "
            "strftime('%Y-%m-%dT%H:%M:%f', 'now')"
        )
