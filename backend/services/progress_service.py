from database import get_connection


def get_progress():
    with get_connection() as connection:
        task_count = connection.execute("SELECT COUNT(*) FROM tasks").fetchone()[0]
        mood_checkin_count = connection.execute("SELECT COUNT(*) FROM moods").fetchone()[0]
    return {"task_count": task_count, "mood_checkin_count": mood_checkin_count}
