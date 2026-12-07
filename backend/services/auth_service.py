import sqlite3

from werkzeug.security import check_password_hash, generate_password_hash

from database import get_connection


def public_user(row):
    return {"id": row["id"], "name": row["name"], "email": row["email"]}


def register_user(name, email, password):
    try:
        with get_connection() as connection:
            cursor = connection.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                (name, email, generate_password_hash(password)),
            )
            row = connection.execute(
                "SELECT id, name, email FROM users WHERE id = ?",
                (cursor.lastrowid,),
            ).fetchone()
    except sqlite3.IntegrityError:
        return None
    return public_user(row)


def authenticate_user(email, password):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT id, name, email, password_hash FROM users WHERE email = ?",
            (email,),
        ).fetchone()
    if row is None or not check_password_hash(row["password_hash"], password):
        return None
    return public_user(row)


def get_user(user_id):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT id, name, email FROM users WHERE id = ?", (user_id,)
        ).fetchone()
    return public_user(row) if row else None
