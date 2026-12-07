from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from database import get_connection
from models.database_models import serialize_task


def get_dashboard(user_id, timezone_name="UTC"):
    if not isinstance(timezone_name, str) or len(timezone_name) > 64:
        student_timezone = timezone.utc
    else:
        try:
            student_timezone = ZoneInfo(timezone_name)
        except (ZoneInfoNotFoundError, ValueError):
            student_timezone = timezone.utc

    today = datetime.now(student_timezone).date()
    week_start = today - timedelta(days=today.weekday())
    week_end = week_start + timedelta(days=7)
    activity_start = today - timedelta(days=6)
    tomorrow = today + timedelta(days=1)
    week_start_utc = _utc_midnight(week_start, student_timezone)
    week_end_utc = _utc_midnight(week_end, student_timezone)
    activity_start_utc = _utc_midnight(activity_start, student_timezone)
    today_start_utc = _utc_midnight(today, student_timezone)
    tomorrow_utc = _utc_midnight(tomorrow, student_timezone)

    with get_connection() as connection:
        student = connection.execute(
            "SELECT name FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        if student is None:
            return None

        task_counts = connection.execute(
            "SELECT COUNT(*) AS total, "
            "COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) "
            "AS completed, "
            "COALESCE(SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END), 0) "
            "AS pending, "
            "COALESCE(SUM(CASE WHEN completed IS NULL THEN 1 ELSE 0 END), 0) "
            "AS untracked "
            "FROM tasks WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        today_tasks = connection.execute(
            "SELECT id, title, description, created_at, updated_at, due_date, "
            "priority, completed, completed_at "
            "FROM tasks WHERE user_id = ? AND due_date = ? "
            "ORDER BY completed ASC, "
            "CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, id",
            (user_id, today.isoformat()),
        ).fetchall()
        recent_moods = connection.execute(
            "SELECT id, mood, created_at FROM moods "
            "WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 5",
            (user_id,),
        ).fetchall()
        mood_count = connection.execute(
            "SELECT COUNT(*) FROM moods WHERE user_id = ?", (user_id,)
        ).fetchone()[0]
        focus_summary = connection.execute(
            "SELECT "
            "COALESCE(SUM(duration_minutes), 0) AS today_minutes, "
            "COUNT(*) AS completed_focus_sessions "
            "FROM focus_sessions WHERE user_id = ? AND session_type = 'focus' "
            "AND status = 'completed' AND completed_at >= ? AND completed_at < ?",
            (user_id, today_start_utc, tomorrow_utc),
        ).fetchone()
        weekly_counts = connection.execute(
            "SELECT COUNT(*) AS total, "
            "COALESCE(SUM(CASE WHEN completed IS NOT NULL THEN 1 ELSE 0 END), 0) "
            "AS tracked, "
            "COALESCE(SUM(completed), 0) AS completed, "
            "COALESCE(SUM(CASE WHEN completed IS NULL THEN 1 ELSE 0 END), 0) "
            "AS untracked "
            "FROM tasks WHERE user_id = ? "
            "AND created_at >= ? AND created_at < ?",
            (
                user_id,
                week_start_utc,
                week_end_utc,
            ),
        ).fetchone()
        daily_counts = connection.execute(
            "SELECT completed_at FROM tasks "
            "WHERE user_id = ? AND completed = 1 "
            "AND completed_at >= ? AND completed_at < ? "
            "ORDER BY completed_at",
            (
                user_id,
                activity_start_utc,
                tomorrow_utc,
            ),
        ).fetchall()

    total_tasks = task_counts["total"]
    completed_tasks = task_counts["completed"]
    weekly_total = weekly_counts["total"]
    weekly_tracked = weekly_counts["tracked"]
    weekly_completed = weekly_counts["completed"]
    activity_by_date = {}
    for row in daily_counts:
        completed_at = datetime.fromisoformat(row["completed_at"])
        if completed_at.tzinfo is None:
            completed_at = completed_at.replace(tzinfo=timezone.utc)
        activity_date = completed_at.astimezone(student_timezone).date().isoformat()
        activity_by_date[activity_date] = activity_by_date.get(activity_date, 0) + 1
    daily_activity = [
        {
            "date": (activity_start + timedelta(days=offset)).isoformat(),
            "completed": activity_by_date.get(
                (activity_start + timedelta(days=offset)).isoformat(), 0
            ),
        }
        for offset in range(7)
    ]
    mood_history = [
        {
            "id": row["id"],
            "mood": row["mood"],
            "created_at": row["created_at"],
        }
        for row in recent_moods
    ]

    return {
        "student": {"name": student["name"]},
        "tasks": {
            "total": total_tasks,
            "completed": completed_tasks,
            "pending": task_counts["pending"],
            "untracked": task_counts["untracked"],
            "today": [serialize_task(row) for row in today_tasks],
        },
        "mood": {
            "latest": mood_history[0] if mood_history else None,
            "recent": mood_history,
        },
        "focus": {
            "available": True,
            "today_minutes": focus_summary["today_minutes"],
            "completed_focus_sessions": focus_summary["completed_focus_sessions"],
        },
        "weekly_progress": {
            "completed": weekly_completed,
            "total": weekly_total,
            "tracked": weekly_tracked,
            "untracked": weekly_counts["untracked"],
            "percentage": (
                round(weekly_completed / weekly_tracked * 100)
                if weekly_tracked
                else 0
            ),
            "daily_activity": daily_activity,
        },
        "task_count": total_tasks,
        "mood_checkin_count": mood_count,
    }


def _utc_midnight(day, student_timezone):
    local_midnight = datetime.combine(day, time.min, tzinfo=student_timezone)
    return (
        local_midnight.astimezone(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "")
    )
