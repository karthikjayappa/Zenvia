import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import database


class ProgressApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        database.DATABASE_PATH = Path(self.temp_directory.name) / "progress.db"
        from app import create_app

        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "progress-test-secret",
                "FRONTEND_ORIGINS": ("http://localhost:5173",),
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temp_directory.cleanup()

    @staticmethod
    def csrf(client):
        return client.get("/api/auth/csrf").json["csrf_token"]

    def create_student(self, client, email):
        response = client.post(
            "/api/auth/register",
            json={
                "name": email.split("@")[0],
                "email": email,
                "password": "safe-pass-123",
            },
            headers={"X-CSRF-Token": self.csrf(client)},
        )
        self.assertEqual(response.status_code, 201)
        user_id = response.json["user"]["id"]
        response = client.post(
            "/api/auth/login",
            json={"email": email, "password": "safe-pass-123"},
            headers={"X-CSRF-Token": self.csrf(client)},
        )
        self.assertEqual(response.status_code, 200)
        return user_id

    @staticmethod
    def stamp(days_ago=0):
        value = datetime.now(timezone.utc) - timedelta(days=days_ago)
        return value.isoformat(timespec="milliseconds").replace("+00:00", "")

    def insert_focus(self, user_id, session_type, status, completed_at, duration):
        timestamp = completed_at or self.stamp()
        with database.get_connection() as connection:
            connection.execute(
                "INSERT INTO focus_sessions "
                "(user_id, duration_minutes, session_type, status, started_at, "
                "remaining_seconds, completed_at, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)",
                (
                    user_id,
                    duration,
                    session_type,
                    status,
                    timestamp,
                    completed_at,
                    timestamp,
                    timestamp,
                ),
            )

    def test_progress_requires_authentication_and_valid_period(self):
        self.assertEqual(self.client.get("/api/progress").status_code, 401)
        self.create_student(self.client, "progress-period@example.com")
        self.assertEqual(
            self.client.get("/api/progress?period=tomorrow").status_code,
            400,
        )

    def test_progress_aggregates_real_records_by_period_and_student(self):
        student_a = self.create_student(self.client, "progress-a@example.com")
        client_b = self.app.test_client()
        student_b = self.create_student(client_b, "progress-b@example.com")
        now = self.stamp()
        recent = self.stamp(5)
        old = self.stamp(60)

        with database.get_connection() as connection:
            connection.executemany(
                "INSERT INTO tasks "
                "(title, user_id, completed, completed_at, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                [
                    ("Completed task", student_a, 1, now, now),
                    ("Pending task", student_a, 0, None, recent),
                    ("Legacy task", student_a, None, None, old),
                    ("Completed without timestamp", student_a, 1, None, old),
                    ("Other student's task", student_b, 1, now, now),
                ],
            )
            connection.executemany(
                "INSERT INTO moods (mood, note, user_id, created_at) "
                "VALUES (?, ?, ?, ?)",
                [
                    ("Good", "private reflection", student_a, now),
                    ("Stressed", "another private reflection", student_a, now),
                    ("Low", "older reflection", student_a, old),
                    ("Great", "another student's reflection", student_b, now),
                ],
            )

        self.insert_focus(student_a, "focus", "completed", now, 25)
        self.insert_focus(student_a, "focus", "cancelled", None, 25)
        self.insert_focus(student_a, "focus", "running", None, 25)
        self.insert_focus(student_a, "short_break", "completed", now, 5)
        self.insert_focus(student_b, "focus", "completed", now, 25)

        response = self.client.get(
            "/api/progress?period=30d",
            headers={"X-Timezone": "UTC"},
        )
        self.assertEqual(response.status_code, 200)
        data = response.json
        self.assertEqual(data["tasks"], {
            "total": 2,
            "completed": 1,
            "pending": 1,
            "untracked": 0,
            "tracked": 2,
            "completion_percentage": 50,
        })
        self.assertEqual(data["focus"]["completed_sessions"], 1)
        self.assertEqual(data["focus"]["total_minutes"], 25)
        self.assertEqual(data["focus"]["average_minutes"], 25)
        self.assertEqual(data["mood"]["checkin_count"], 2)
        self.assertEqual(
            data["mood"]["distribution"],
            {"Great": 0, "Good": 1, "Okay": 0, "Low": 0, "Stressed": 1},
        )
        self.assertEqual(len(data["activity"]), 30)
        today_activity = data["activity"][-1]
        self.assertEqual(today_activity["tasks_completed"], 1)
        self.assertEqual(today_activity["focus_sessions"], 1)
        self.assertEqual(today_activity["focus_minutes"], 25)
        self.assertEqual(today_activity["mood_checkins"], 2)
        self.assertNotIn("note", json.dumps(data))
        self.assertNotIn("private reflection", json.dumps(data))

        all_time = self.client.get("/api/progress?period=all").json
        self.assertEqual(all_time["tasks"]["total"], 4)
        self.assertEqual(all_time["tasks"]["completed"], 2)
        self.assertEqual(all_time["tasks"]["pending"], 1)
        self.assertEqual(all_time["tasks"]["untracked"], 1)
        self.assertEqual(all_time["tasks"]["completion_percentage"], 67)
        self.assertEqual(all_time["focus"]["completed_sessions"], 1)
        self.assertEqual(all_time["mood"]["checkin_count"], 3)
        self.assertEqual(all_time["activity_granularity"], "month")
        self.assertEqual(
            all_time["activity"][-1]["tasks_completed"],
            1,
        )

        student_b_progress = client_b.get("/api/progress?period=all").json
        self.assertEqual(student_b_progress["tasks"]["total"], 1)
        self.assertEqual(student_b_progress["focus"]["completed_sessions"], 1)
        self.assertEqual(student_b_progress["mood"]["checkin_count"], 1)
        self.assertNotIn("private reflection", json.dumps(student_b_progress))

    def test_empty_progress_has_zero_stats_and_daily_buckets(self):
        self.create_student(self.client, "progress-empty@example.com")
        response = self.client.get("/api/progress?period=7d")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["tasks"]["total"], 0)
        self.assertEqual(response.json["tasks"]["completion_percentage"], 0)
        self.assertEqual(response.json["focus"]["completed_sessions"], 0)
        self.assertEqual(response.json["mood"]["checkin_count"], 0)
        self.assertEqual(len(response.json["activity"]), 7)
        self.assertEqual(response.json["recent_activity"], [])
        self.assertTrue(
            all(day["tasks_completed"] == 0 for day in response.json["activity"])
        )

    def test_activity_dates_follow_the_students_browser_timezone(self):
        user_id = self.create_student(self.client, "progress-timezone@example.com")
        now = datetime.now(timezone.utc)
        timestamp = now.isoformat(timespec="milliseconds").replace("+00:00", "")
        with database.get_connection() as connection:
            connection.execute(
                "INSERT INTO tasks "
                "(title, user_id, completed, completed_at, created_at) "
                "VALUES (?, ?, 1, ?, ?)",
                ("Local timezone task", user_id, timestamp, timestamp),
            )

        timezone_name = "Pacific/Kiritimati"
        local_today = now.astimezone(ZoneInfo(timezone_name)).date()
        response = self.client.get(
            "/api/progress?period=7d",
            headers={"X-Timezone": timezone_name},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["range"]["end"], local_today.isoformat())
        self.assertEqual(
            response.json["activity"][-1],
            {
                "date": local_today.isoformat(),
                "tasks_completed": 1,
                "focus_sessions": 0,
                "focus_minutes": 0,
                "mood_checkins": 0,
            },
        )


if __name__ == "__main__":
    unittest.main()
