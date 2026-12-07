from flask import Blueprint, jsonify

auth_bp = Blueprint("auth", __name__)


@auth_bp.route("/api/auth/login", methods=["POST"])
@auth_bp.route("/api/auth/register", methods=["POST"])
def auth_not_configured():
    return jsonify({"error": "Authentication is not configured yet."}), 501
