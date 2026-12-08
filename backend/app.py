import os
import secrets
from hmac import compare_digest

from flask import Flask, jsonify, request, session
from werkzeug.exceptions import RequestEntityTooLarge

from config import DEFAULT_OLLAMA_MODEL, FRONTEND_ORIGINS, STUDY_READER_STORAGE_DIR
from database import init_db
from routes.auth import auth_bp
from routes.accessibility import accessibility_bp
from routes.chatbot import chatbot_bp
from routes.dashboard import dashboard_bp
from routes.focus import focus_bp
from routes.mood import mood_bp
from routes.progress import progress_bp
from routes.tasks import tasks_bp
from routes.study_reader import study_reader_bp
from services.chatbot_service import SlidingWindowRateLimiter


def _positive_int_env(name, default):
    value = os.environ.get(name)
    if value is None:
        return default
    try:
        parsed = int(value)
    except ValueError as error:
        raise ValueError(f"{name} must be a positive integer.") from error
    if parsed < 1:
        raise ValueError(f"{name} must be a positive integer.")
    return parsed


def _temperature_env(name, default):
    value = os.environ.get(name)
    if value is None:
        return default
    try:
        parsed = float(value)
    except ValueError as error:
        raise ValueError(f"{name} must be between 0 and 2.") from error
    if not 0 <= parsed <= 2:
        raise ValueError(f"{name} must be between 0 and 2.")
    return parsed


def create_app(test_config=None):
    app = Flask(__name__)
    cookie_secure = os.environ.get("SESSION_COOKIE_SECURE", "").lower() in {
        "1",
        "true",
        "yes",
    }
    cookie_samesite = os.environ.get("SESSION_COOKIE_SAMESITE", "Lax")
    if cookie_samesite not in {"Lax", "Strict", "None"}:
        raise ValueError("SESSION_COOKIE_SAMESITE must be Lax, Strict, or None.")
    if cookie_samesite == "None" and not cookie_secure:
        raise ValueError("SameSite=None requires SESSION_COOKIE_SECURE=true.")
    app.config.from_mapping(
        SECRET_KEY=os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE=cookie_samesite,
        SESSION_COOKIE_SECURE=cookie_secure,
        FRONTEND_ORIGINS=FRONTEND_ORIGINS,
        CHATBOT_PROVIDER=os.environ.get("CHATBOT_PROVIDER", "ollama").strip().lower(),
        OLLAMA_BASE_URL=os.environ.get(
            "OLLAMA_BASE_URL", "http://127.0.0.1:11434"
        ).rstrip("/"),
        OLLAMA_MODEL=os.environ.get("OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL).strip(),
        OLLAMA_NUM_CTX=_positive_int_env("OLLAMA_NUM_CTX", 2048),
        OLLAMA_NUM_PREDICT=_positive_int_env("OLLAMA_NUM_PREDICT", 256),
        OLLAMA_TEMPERATURE=_temperature_env("OLLAMA_TEMPERATURE", 0.7),
        OLLAMA_KEEP_ALIVE=os.environ.get("OLLAMA_KEEP_ALIVE", "5m").strip(),
        CHATBOT_TIMEOUT_SECONDS=_positive_int_env(
            "CHATBOT_TIMEOUT_SECONDS", 120
        ),
        CHATBOT_QUEUE_TIMEOUT_SECONDS=_positive_int_env(
            "CHATBOT_QUEUE_TIMEOUT_SECONDS", 20
        ),
        CHATBOT_MAX_MESSAGE_LENGTH=_positive_int_env(
            "CHATBOT_MAX_MESSAGE_LENGTH", 2000
        ),
        CHATBOT_MAX_CONTEXT_MESSAGES=_positive_int_env(
            "CHATBOT_MAX_CONTEXT_MESSAGES", 12
        ),
        CHATBOT_RETENTION_HOURS=_positive_int_env(
            "CHATBOT_RETENTION_HOURS", 24
        ),
        CHATBOT_RATE_LIMIT=_positive_int_env("CHATBOT_RATE_LIMIT", 10),
        CHATBOT_RATE_WINDOW_SECONDS=_positive_int_env(
            "CHATBOT_RATE_WINDOW_SECONDS", 60
        ),
        STUDY_READER_MAX_UPLOAD_MB=_positive_int_env(
            "STUDY_READER_MAX_UPLOAD_MB", 20
        ),
        STUDY_READER_MAX_PAGES=_positive_int_env(
            "STUDY_READER_MAX_PAGES", 500
        ),
        STUDY_READER_SIMPLIFY_MAX_CHARS=_positive_int_env(
            "STUDY_READER_SIMPLIFY_MAX_CHARS", 4000
        ),
        STUDY_READER_STORAGE_DIR=STUDY_READER_STORAGE_DIR,
    )
    if test_config:
        app.config.update(test_config)
    if not 2 <= app.config["CHATBOT_MAX_CONTEXT_MESSAGES"] <= 40:
        raise ValueError(
            "CHATBOT_MAX_CONTEXT_MESSAGES must be between 2 and 40."
        )
    if app.config["CHATBOT_RETENTION_HOURS"] > 720:
        raise ValueError("CHATBOT_RETENTION_HOURS must be 720 or fewer.")
    if (
        app.config["OLLAMA_NUM_CTX"] < 1
        or app.config["OLLAMA_NUM_PREDICT"] < 1
        or app.config["OLLAMA_NUM_PREDICT"] >= app.config["OLLAMA_NUM_CTX"]
    ):
        raise ValueError("OLLAMA_NUM_PREDICT must be positive and less than OLLAMA_NUM_CTX.")
    if not 0 <= app.config["OLLAMA_TEMPERATURE"] <= 2:
        raise ValueError("OLLAMA_TEMPERATURE must be between 0 and 2.")
    if not app.config["OLLAMA_KEEP_ALIVE"]:
        raise ValueError("OLLAMA_KEEP_ALIVE must not be empty.")
    app.config["STUDY_READER_MAX_UPLOAD_BYTES"] = (
        app.config["STUDY_READER_MAX_UPLOAD_MB"] * 1024 * 1024
    )
    app.config["MAX_CONTENT_LENGTH"] = (
        app.config["STUDY_READER_MAX_UPLOAD_BYTES"] + 128 * 1024
    )
    app.extensions["chatbot_rate_limiter"] = SlidingWindowRateLimiter()
    app.extensions["study_reader_simplify_limiter"] = SlidingWindowRateLimiter()

    app.register_blueprint(auth_bp)
    app.register_blueprint(accessibility_bp)
    app.register_blueprint(study_reader_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(mood_bp)
    app.register_blueprint(focus_bp)
    app.register_blueprint(chatbot_bp)
    app.register_blueprint(progress_bp)

    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({"error": "Not found."}), 404

    @app.errorhandler(RequestEntityTooLarge)
    def request_too_large(_error):
        return jsonify({"error": "The uploaded file exceeds the configured size limit."}), 413

    @app.after_request
    def configure_cors(response):
        origin = request.headers.get("Origin")
        if origin in app.config["FRONTEND_ORIGINS"]:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Credentials"] = "true"
            response.headers["Access-Control-Allow-Headers"] = (
                "Content-Type, X-CSRF-Token, X-Timezone"
            )
            response.headers["Access-Control-Allow-Methods"] = (
                "GET, POST, PUT, PATCH, DELETE, OPTIONS"
            )
            response.headers.add("Vary", "Origin")
        return response

    @app.before_request
    def validate_csrf():
        if (
            request.path.startswith("/api/")
            and request.method not in {"GET", "HEAD", "OPTIONS"}
        ):
            expected = session.get("csrf_token")
            supplied = request.headers.get("X-CSRF-Token", "")
            if not expected or not compare_digest(expected, supplied):
                return jsonify({"error": "A valid CSRF token is required."}), 400
        return None

    init_db()
    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        debug=os.environ.get("FLASK_DEBUG", "").lower() in {"1", "true", "yes"},
        port=int(os.environ.get("FLASK_PORT", "5000")),
    )
