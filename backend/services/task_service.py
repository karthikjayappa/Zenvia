from database import get_connection
from models.database_models import serialize_task


def list_tasks(user_id):
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT id, title, created_at FROM tasks WHERE user_id = ? ORDER BY id",
            (user_id,),
        ).fetchall()
    return [serialize_task(row) for row in rows]


def add_task(title, user_id):
    with get_connection() as connection:
        cursor = connection.execute(
            "INSERT INTO tasks (title, user_id) VALUES (?, ?)", (title, user_id)
        )
        row = connection.execute(
            "SELECT id, title, created_at FROM tasks WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
    return serialize_task(row)
