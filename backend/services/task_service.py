from database import get_connection
from models.database_models import serialize_task


def list_tasks():
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT id, title, created_at FROM tasks ORDER BY id"
        ).fetchall()
    return [serialize_task(row) for row in rows]


def add_task(title):
    with get_connection() as connection:
        cursor = connection.execute("INSERT INTO tasks (title) VALUES (?)", (title,))
        row = connection.execute(
            "SELECT id, title, created_at FROM tasks WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
    return serialize_task(row)
