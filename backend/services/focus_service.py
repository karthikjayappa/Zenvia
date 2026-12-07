from datetime import date, datetime, time, timedelta, timezone
from math import ceil
import sqlite3
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from database import get_connection

SESSION_DURATIONS = {
    "focus": 25,
    "short_break": 5,
    "long_break": 15,
}
SESSION_FIELDS = (
    "id, user_id, duration_minutes, session_type, status, started_at, "
    "ends_at, remaining_seconds, completed_at, created_at, updated_at"
)


class FocusStateError(Exception):
    def __init__(self, message, status_code=409):
        super().__init__(message)
        self.status_code = status_code


def start_session(user_id, session_type):
    duration_minutes = SESSION_DURATIONS[session_type]
    now = _now()
    now_text = _format_timestamp(now)
    ends_at = _format_timestamp(now + timedelta(minutes=duration_minutes))
    try:
        with get_connection() as connection:
            active = connection.execute(
                "SELECT id FROM focus_sessions WHERE user_id = ? "
                "AND status IN ('running', 'paused')",
                (user_id,),
            ).fetchone()
            if active is not None:
                return None

            cursor = connection.execute(
                "INSERT INTO focus_sessions "
                "(user_id, duration_minutes, session_type, status, started_at, "
                "ends_at, remaining_seconds, created_at, updated_at) "
                "VALUES (?, ?, ?, 'running', ?, ?, ?, ?, ?)",
                (
                    user_id,
                    duration_minutes,
                    session_type,
                    now_text,
                    ends_at,
                    duration_minutes * 60,
                    now_text,
                    now_text,
                ),
            )
            row = connection.execute(
                f"SELECT {SESSION_FIELDS} FROM focus_sessions WHERE id = ?",
                (cursor.lastrowid,),
            ).fetchone()
    except sqlite3.IntegrityError:
        return None
    return _serialize_session(row, now)


def get_active_session(user_id):
    with get_connection() as connection:
        row = connection.execute(
            f"SELECT {SESSION_FIELDS} FROM focus_sessions "
            "WHERE user_id = ? AND status IN ('running', 'paused')",
            (user_id,),
        ).fetchone()
    return _serialize_session(row) if row is not None else None


def pause_session(session_id, user_id):
    now = _now()
    with get_connection() as connection:
        row = _get_owned_session(connection, session_id, user_id)
        if row is None:
            return None
        if row["status"] != "running":
            raise FocusStateError("Only a running session can be paused.")

        remaining_seconds = _remaining_seconds(row["ends_at"], now)
        if remaining_seconds == 0:
            raise FocusStateError("The timer has elapsed; complete or cancel it.")
        connection.execute(
            "UPDATE focus_sessions SET status = 'paused', ends_at = NULL, "
            "remaining_seconds = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (remaining_seconds, _format_timestamp(now), session_id, user_id),
        )
        refreshed = _get_owned_session(connection, session_id, user_id)
    return _serialize_session(refreshed, now)


def resume_session(session_id, user_id):
    now = _now()
    with get_connection() as connection:
        row = _get_owned_session(connection, session_id, user_id)
        if row is None:
            return None
        if row["status"] != "paused":
            raise FocusStateError("Only a paused session can be resumed.")
        remaining_seconds = row["remaining_seconds"]
        if remaining_seconds <= 0:
            raise FocusStateError("This session has no time remaining.")

        ends_at = _format_timestamp(now + timedelta(seconds=remaining_seconds))
        connection.execute(
            "UPDATE focus_sessions SET status = 'running', ends_at = ?, "
            "updated_at = ? WHERE id = ? AND user_id = ?",
            (ends_at, _format_timestamp(now), session_id, user_id),
        )
        refreshed = _get_owned_session(connection, session_id, user_id)
    return _serialize_session(refreshed, now)


def complete_session(session_id, user_id):
    now = _now()
    with get_connection() as connection:
        row = _get_owned_session(connection, session_id, user_id)
        if row is None:
            return None
        if row["status"] == "completed":
            return _serialize_session(row, now)
        if row["status"] != "running":
            raise FocusStateError("Only a running session can be completed.")
        if _remaining_seconds(row["ends_at"], now) > 0:
            raise FocusStateError("The timer must finish before this session is recorded.")

        now_text = _format_timestamp(now)
        connection.execute(
            "UPDATE focus_sessions SET status = 'completed', remaining_seconds = 0, "
            "completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (now_text, now_text, session_id, user_id),
        )
        refreshed = _get_owned_session(connection, session_id, user_id)
    return _serialize_session(refreshed, now)


def cancel_session(session_id, user_id):
    now = _now()
    with get_connection() as connection:
        row = _get_owned_session(connection, session_id, user_id)
        if row is None:
            return None
        if row["status"] == "completed":
            raise FocusStateError("A completed session cannot be cancelled.")
        if row["status"] == "cancelled":
            return _serialize_session(row, now)

        now_text = _format_timestamp(now)
        connection.execute(
            "UPDATE focus_sessions SET status = 'cancelled', ends_at = NULL, "
            "remaining_seconds = 0, updated_at = ? WHERE id = ? AND user_id = ?",
            (now_text, session_id, user_id),
        )
        refreshed = _get_owned_session(connection, session_id, user_id)
    return _serialize_session(refreshed, now)


def get_session_history(user_id, limit=20):
    with get_connection() as connection:
        rows = connection.execute(
            f"SELECT {SESSION_FIELDS} FROM focus_sessions "
            "WHERE user_id = ? ORDER BY started_at DESC, id DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    now = _now()
    return [_serialize_session(row, now) for row in rows]


def get_focus_summary(user_id, timezone_name="UTC"):
    student_timezone = _get_timezone(timezone_name)
    today = datetime.now(student_timezone).date()
    tomorrow = today + timedelta(days=1)
    start_at = _local_midnight_utc(today, student_timezone)
    end_at = _local_midnight_utc(tomorrow, student_timezone)

    with get_connection() as connection:
        row = connection.execute(
            "SELECT "
            "COALESCE(SUM(CASE WHEN session_type = 'focus' "
            "THEN duration_minutes ELSE 0 END), 0) AS today_focus_minutes, "
            "COALESCE(SUM(CASE WHEN session_type = 'focus' THEN 1 ELSE 0 END), 0) "
            "AS completed_focus_sessions, "
            "COALESCE(SUM(CASE WHEN session_type != 'focus' THEN 1 ELSE 0 END), 0) "
            "AS completed_break_sessions, COUNT(*) AS completed_sessions "
            "FROM focus_sessions WHERE user_id = ? AND status = 'completed' "
            "AND completed_at >= ? AND completed_at < ?",
            (user_id, start_at, end_at),
        ).fetchone()
    return {
        "today_focus_minutes": row["today_focus_minutes"],
        "completed_focus_sessions": row["completed_focus_sessions"],
        "completed_break_sessions": row["completed_break_sessions"],
        "completed_sessions": row["completed_sessions"],
    }


def _get_owned_session(connection, session_id, user_id):
    return connection.execute(
        f"SELECT {SESSION_FIELDS} FROM focus_sessions "
        "WHERE id = ? AND user_id = ?",
        (session_id, user_id),
    ).fetchone()


def _serialize_session(row, now=None):
    if now is None:
        now = _now()
    remaining_seconds = (
        _remaining_seconds(row["ends_at"], now)
        if row["status"] == "running"
        else row["remaining_seconds"]
    )
    return {
        "id": row["id"],
        "duration_minutes": row["duration_minutes"],
        "session_type": row["session_type"],
        "status": row["status"],
        "started_at": row["started_at"],
        "ends_at": row["ends_at"],
        "server_now": _format_timestamp(now),
        "remaining_seconds": remaining_seconds,
        "completed_at": row["completed_at"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _remaining_seconds(ends_at, now):
    if not ends_at:
        return 0
    return max(0, ceil((_parse_timestamp(ends_at) - now).total_seconds()))


def _now():
    return datetime.now(timezone.utc)


def _format_timestamp(value):
    return value.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _parse_timestamp(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _get_timezone(timezone_name):
    if not isinstance(timezone_name, str) or len(timezone_name) > 64:
        return timezone.utc
    try:
        return ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError):
        return timezone.utc


def _local_midnight_utc(day: date, student_timezone):
    return _format_timestamp(
        datetime.combine(day, time.min, tzinfo=student_timezone).astimezone(timezone.utc)
    )
