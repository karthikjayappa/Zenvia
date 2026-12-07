from database import get_connection
from models.database_models import serialize_task

TASK_FIELDS = (
    "id, title, description, created_at, updated_at, due_date, priority, "
    "completed, completed_at"
)


def list_tasks(user_id):
    with get_connection() as connection:
        rows = connection.execute(
            f"SELECT {TASK_FIELDS} FROM tasks WHERE user_id = ? ORDER BY id",
            (user_id,),
        ).fetchall()
    return [serialize_task(row) for row in rows]


def get_task(task_id, user_id):
    with get_connection() as connection:
        row = connection.execute(
            f"SELECT {TASK_FIELDS} FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        ).fetchone()
    return serialize_task(row) if row is not None else None


def add_task(
    title,
    user_id,
    description="",
    due_date=None,
    priority="medium",
    status="pending",
):
    completed = int(status == "completed")
    with get_connection() as connection:
        cursor = connection.execute(
            "INSERT INTO tasks "
            "(title, description, user_id, due_date, priority, completed, "
            "completed_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, "
            "CASE WHEN ? = 1 THEN strftime('%Y-%m-%dT%H:%M:%f', 'now') END, "
            "strftime('%Y-%m-%dT%H:%M:%f', 'now'))",
            (
                title,
                description,
                user_id,
                due_date,
                priority,
                completed,
                completed,
            ),
        )
        row = connection.execute(
            f"SELECT {TASK_FIELDS} FROM tasks WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    return serialize_task(row)


def update_task(
    task_id,
    user_id,
    title,
    description,
    due_date,
    priority,
    status=None,
):
    with get_connection() as connection:
        current = connection.execute(
            "SELECT completed, completed_at FROM tasks "
            "WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        ).fetchone()
        if current is None:
            return None

        completed = current["completed"]
        completed_at = current["completed_at"]
        if status == "completed":
            if completed != 1:
                completed_at = connection.execute(
                    "SELECT strftime('%Y-%m-%dT%H:%M:%f', 'now')"
                ).fetchone()[0]
            completed = 1
        elif status == "pending":
            completed = 0
            completed_at = None

        connection.execute(
            "UPDATE tasks SET title = ?, description = ?, due_date = ?, "
            "priority = ?, completed = ?, completed_at = ?, "
            "updated_at = strftime('%Y-%m-%dT%H:%M:%f', 'now') "
            "WHERE id = ? AND user_id = ?",
            (
                title,
                description,
                due_date,
                priority,
                completed,
                completed_at,
                task_id,
                user_id,
            ),
        )
        row = connection.execute(
            f"SELECT {TASK_FIELDS} FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        ).fetchone()
    return serialize_task(row)


def delete_task(task_id, user_id):
    with get_connection() as connection:
        cursor = connection.execute(
            "DELETE FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        )
    return cursor.rowcount > 0


def set_task_completed(task_id, user_id, completed):
    with get_connection() as connection:
        cursor = connection.execute(
            "UPDATE tasks SET completed = ?, "
            "completed_at = CASE WHEN ? = 1 "
            "THEN strftime('%Y-%m-%dT%H:%M:%f', 'now') ELSE NULL END, "
            "updated_at = strftime('%Y-%m-%dT%H:%M:%f', 'now') "
            "WHERE id = ? AND user_id = ?",
            (int(completed), int(completed), task_id, user_id),
        )
        if cursor.rowcount == 0:
            return None
        row = connection.execute(
            f"SELECT {TASK_FIELDS} FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        ).fetchone()
    return serialize_task(row)
