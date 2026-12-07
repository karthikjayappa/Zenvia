from functools import wraps

from flask import g, jsonify, session


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        user_id = session.get("user_id")
        if not isinstance(user_id, int):
            return jsonify({"error": "Authentication is required."}), 401
        g.user_id = user_id
        return view(*args, **kwargs)

    return wrapped
