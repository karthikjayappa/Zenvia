from database import get_connection
from config import ALLOWED_MOODS
from models.database_models import serialize_mood


def list_moods(user_id):
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT id, mood, note, created_at FROM moods "
            "WHERE user_id = ? ORDER BY id DESC",
            (user_id,),
        ).fetchall()
    return [serialize_mood(row) for row in rows]


def add_mood(mood, note, user_id):
    with get_connection() as connection:
        cursor = connection.execute(
            "INSERT INTO moods (mood, note, user_id) VALUES (?, ?, ?)",
            (mood, note, user_id),
        )
        row = connection.execute(
            "SELECT id, mood, note, created_at FROM moods WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    return serialize_mood(row)
