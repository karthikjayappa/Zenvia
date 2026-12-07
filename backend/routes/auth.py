import re
import secrets

from flask import Blueprint, jsonify, request, session

from auth import login_required
from services.auth_service import authenticate_user, get_user, register_user

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
auth_bp = Blueprint("auth", __name__)


def csrf_token():
    token = secrets.token_urlsafe(32)
    session["csrf_token"] = token
    return token


@auth_bp.get("/api/auth/csrf")
def get_csrf_token():
    token = session.get("csrf_token") or csrf_token()
    return jsonify({"csrf_token": token})


@auth_bp.get("/api/auth/me")
@login_required
def current_user():
    user = get_user(session["user_id"])
    if user is None:
        session.clear()
        return jsonify({"error": "Authentication is required."}), 401
    return jsonify({"user": user})


@auth_bp.post("/api/auth/register")
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400

    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 100:
        return jsonify({"error": "Name must be between 1 and 100 characters."}), 400
    if (
        not isinstance(email, str)
        or len(email.strip()) > 254
        or not EMAIL_PATTERN.fullmatch(email.strip())
    ):
        return jsonify({"error": "Enter a valid email address."}), 400
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        return jsonify({"error": "Password must be between 8 and 128 characters."}), 400

    user = register_user(name.strip(), email.strip().lower(), password)
    if user is None:
        return jsonify({"error": "An account with that email already exists."}), 409

    return jsonify({"user": user, "message": "Account created successfully."}), 201


@auth_bp.post("/api/auth/login")
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required."}), 400
    email = data.get("email")
    password = data.get("password")
    if (
        not isinstance(email, str)
        or len(email.strip()) > 254
        or not EMAIL_PATTERN.fullmatch(email.strip())
        or not isinstance(password, str)
        or not 1 <= len(password) <= 128
    ):
        return jsonify({"error": "Enter a valid email and password."}), 400

    user = authenticate_user(email.strip().lower(), password)
    if user is None:
        return jsonify({"error": "Email or password is incorrect."}), 401

    session.clear()
    session["user_id"] = user["id"]
    token = csrf_token()
    return jsonify({"user": user, "csrf_token": token})


@auth_bp.post("/api/auth/logout")
@login_required
def logout():
    session.clear()
    token = csrf_token()
    return jsonify({"message": "Signed out successfully.", "csrf_token": token})
