from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from config import ALLOWED_MOODS
from database import get_connection

PROGRESS_PERIODS = {"7d": 6, "30d": 29, "all": None}


def get_progress(user_id, period="7d", timezone_name="UTC"):
    if period not in PROGRESS_PERIODS:
        raise ValueError("Period must be 7d, 30d, or all.")

    student_timezone = _get_timezone(timezone_name)
    today = datetime.now(student_timezone).date()
    start_day = (
        today - timedelta(days=PROGRESS_PERIODS[period])
        if PROGRESS_PERIODS[period] is not None
        else None
    )
    start_at = _local_midnight_utc(start_day, student_timezone) if start_day else None
    end_at = _local_midnight_utc(today + timedelta(days=1), student_timezone)

    with get_connection() as connection:
        task_counts = connection.execute(
            "SELECT COUNT(*) AS total, "
            "COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) "
            "AS completed, "
            "COALESCE(SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END), 0) "
            "AS pending, "
            "COALESCE(SUM(CASE WHEN completed IS NULL THEN 1 ELSE 0 END), 0) "
            "AS untracked "
            "FROM tasks WHERE user_id = ?"
            + _time_filter(start_day, "created_at"),
            _time_parameters(user_id, start_at, end_at, start_day),
        ).fetchone()
        completed_tasks = connection.execute(
            "SELECT id, title, completed_at FROM tasks "
            "WHERE user_id = ? AND completed = 1 AND completed_at IS NOT NULL"
            + _time_filter(start_day, "completed_at"),
            _time_parameters(user_id, start_at, end_at, start_day),
        ).fetchall()
        focus_sessions = connection.execute(
            "SELECT id, duration_minutes, completed_at FROM focus_sessions "
            "WHERE user_id = ? AND session_type = 'focus' AND status = 'completed' "
            "AND completed_at IS NOT NULL"
            + _time_filter(start_day, "completed_at"),
            _time_parameters(user_id, start_at, end_at, start_day),
        ).fetchall()
        moods = connection.execute(
            "SELECT id, mood, created_at FROM moods WHERE user_id = ?"
            + _time_filter(start_day, "created_at"),
            _time_parameters(user_id, start_at, end_at, start_day),
        ).fetchall()

    completed = int(task_counts["completed"])
    pending = int(task_counts["pending"])
    tracked = completed + pending
    total_minutes = sum(row["duration_minutes"] for row in focus_sessions)
    mood_distribution = {mood: 0 for mood in ALLOWED_MOODS}

    activity, granularity = _build_activity(
        period,
        start_day,
        today,
        student_timezone,
        completed_tasks,
        focus_sessions,
        moods,
    )
    recent_focus = sorted(
        focus_sessions,
        key=lambda row: (_parse_timestamp(row["completed_at"]), row["id"]),
        reverse=True,
    )
    recent_moods = sorted(
        moods,
        key=lambda row: (_parse_timestamp(row["created_at"]), row["id"]),
        reverse=True,
    )
    recent_activity = []

    for row in completed_tasks:
        timestamp = row["completed_at"]
        moment = _parse_timestamp(timestamp)
        recent_activity.append(
            (
                moment,
                row["id"],
                {
                    "id": f"task-{row['id']}",
                    "type": "task",
                    "label": "Task completed",
                    "detail": row["title"],
                    "timestamp": timestamp,
                },
            )
        )
    for row in focus_sessions:
        timestamp = row["completed_at"]
        moment = _parse_timestamp(timestamp)
        recent_activity.append(
            (
                moment,
                row["id"],
                {
                    "id": f"focus-{row['id']}",
                    "type": "focus",
                    "label": "Focus session completed",
                    "detail": f"{row['duration_minutes']} minute focus session",
                    "timestamp": timestamp,
                },
            )
        )
    for row in moods:
        timestamp = row["created_at"]
        moment = _parse_timestamp(timestamp)
        recent_activity.append(
            (
                moment,
                row["id"],
                {
                    "id": f"mood-{row['id']}",
                    "type": "mood",
                    "label": "Mood check-in recorded",
                    "detail": row["mood"],
                    "timestamp": timestamp,
                },
            )
        )

    recent_activity.sort(key=lambda event: (event[0], event[1]), reverse=True)
    for row in moods:
        mood_distribution[row["mood"]] += 1

    return {
        "period": period,
        "range": {
            "start": start_day.isoformat() if start_day else None,
            "end": today.isoformat(),
        },
        "tasks": {
            "total": int(task_counts["total"]),
            "completed": completed,
            "pending": pending,
            "untracked": int(task_counts["untracked"]),
            "tracked": tracked,
            "completion_percentage": round(completed / tracked * 100) if tracked else 0,
        },
        "focus": {
            "completed_sessions": len(focus_sessions),
            "total_minutes": total_minutes,
            "average_minutes": (
                round(total_minutes / len(focus_sessions), 1)
                if focus_sessions
                else 0
            ),
            "recent": [
                {
                    "id": row["id"],
                    "duration_minutes": row["duration_minutes"],
                    "completed_at": row["completed_at"],
                }
                for row in recent_focus[:5]
            ],
        },
        "mood": {
            "checkin_count": len(moods),
            "distribution": mood_distribution,
            "recent": [
                {
                    "id": row["id"],
                    "mood": row["mood"],
                    "created_at": row["created_at"],
                }
                for row in recent_moods[:5]
            ],
        },
        "activity_granularity": granularity,
        "activity": activity,
        "recent_activity": [event[2] for event in recent_activity[:20]],
    }


def _time_filter(start_day, column):
    if start_day:
        return f" AND {column} >= ? AND {column} < ?"
    return f" AND {column} < ?"


def _time_parameters(user_id, start_at, end_at, start_day):
    return (user_id, start_at, end_at) if start_day else (user_id, end_at)


def _build_activity(
    period,
    start_day,
    today,
    student_timezone,
    completed_tasks,
    focus_sessions,
    moods,
):
    monthly = period == "all"
    events = []
    for row in completed_tasks:
        events.append((_parse_timestamp(row["completed_at"]), "task", 1))
    for row in focus_sessions:
        events.append(
            (
                _parse_timestamp(row["completed_at"]),
                "focus",
                row["duration_minutes"],
            )
        )
    for row in moods:
        events.append((_parse_timestamp(row["created_at"]), "mood", 1))

    event_buckets = {}
    for timestamp, event_type, amount in events:
        local_time = timestamp.astimezone(student_timezone)
        key = local_time.strftime("%Y-%m") if monthly else local_time.date().isoformat()
        bucket = event_buckets.setdefault(
            key,
            {
                "date": key,
                "tasks_completed": 0,
                "focus_sessions": 0,
                "focus_minutes": 0,
                "mood_checkins": 0,
            },
        )
        if event_type == "task":
            bucket["tasks_completed"] += amount
        elif event_type == "focus":
            bucket["focus_sessions"] += 1
            bucket["focus_minutes"] += amount
        else:
            bucket["mood_checkins"] += amount

    if monthly:
        if not event_buckets:
            return [], "month"
        first_month = min(
            datetime.strptime(key, "%Y-%m").date().replace(day=1)
            for key in event_buckets
        )
        current_month = today.replace(day=1)
        dates = []
        month = first_month
        while month <= current_month:
            dates.append(month.strftime("%Y-%m"))
            month = (
                month.replace(year=month.year + 1, month=1)
                if month.month == 12
                else month.replace(month=month.month + 1)
            )
    else:
        dates = [
            (start_day + timedelta(days=offset)).isoformat()
            for offset in range((today - start_day).days + 1)
        ]

    return [
        event_buckets.get(
            key,
            {
                "date": key,
                "tasks_completed": 0,
                "focus_sessions": 0,
                "focus_minutes": 0,
                "mood_checkins": 0,
            },
        )
        for key in dates
    ], "month" if monthly else "day"


def _get_timezone(timezone_name):
    if not isinstance(timezone_name, str) or len(timezone_name) > 64:
        return timezone.utc
    try:
        return ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError):
        return timezone.utc


def _local_midnight_utc(day: date, student_timezone):
    return (
        datetime.combine(day, time.min, tzinfo=student_timezone)
        .astimezone(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "")
    )


def _parse_timestamp(value):
    timestamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    return timestamp
