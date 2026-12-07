from database import get_connection


def get_progress(user_id):
    with get_connection() as connection:
        task_count = connection.execute(
            "SELECT COUNT(*) FROM tasks WHERE user_id = ?", (user_id,)
        ).fetchone()[0]
        mood_checkin_count = connection.execute(
            "SELECT COUNT(*) FROM moods WHERE user_id = ?", (user_id,)
        ).fetchone()[0]
    return {"task_count": task_count, "mood_checkin_count": mood_checkin_count}
