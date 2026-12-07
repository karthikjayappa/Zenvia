import sqlite3
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import database


class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        database.DATABASE_PATH = Path(self.temp_directory.name) / "dashboard.db"
        from app import create_app

        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "dashboard-test-secret",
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
        student = response.json["user"]
        response = client.post(
            "/api/auth/login",
            json={"email": email, "password": "safe-pass-123"},
            headers={"X-CSRF-Token": self.csrf(client)},
        )
        self.assertEqual(response.status_code, 200)
        return student["id"]

    def test_dashboard_requires_auth_and_returns_real_empty_state(self):
        self.assertEqual(self.client.get("/api/dashboard").status_code, 401)
        self.create_student(self.client, "empty@example.com")

        response = self.client.get("/api/dashboard")
        self.assertEqual(response.status_code, 200)
        data = response.json
        self.assertEqual(data["student"]["name"], "empty")
        self.assertEqual(data["tasks"], {
            "total": 0,
            "completed": 0,
            "pending": 0,
            "untracked": 0,
            "today": [],
        })
        self.assertIsNone(data["mood"]["latest"])
        self.assertEqual(data["mood"]["recent"], [])
        self.assertEqual(
            data["focus"],
            {
                "available": True,
                "today_minutes": 0,
                "completed_focus_sessions": 0,
            },
        )
        self.assertEqual(data["weekly_progress"]["completed"], 0)
        self.assertEqual(data["weekly_progress"]["total"], 0)
        self.assertEqual(data["weekly_progress"]["tracked"], 0)
        self.assertEqual(data["weekly_progress"]["untracked"], 0)
        self.assertEqual(data["weekly_progress"]["percentage"], 0)
        activity = data["weekly_progress"]["daily_activity"]
        self.assertEqual(len(activity), 7)
        self.assertEqual([entry["completed"] for entry in activity], [0] * 7)

    def test_dashboard_counts_and_activity_are_isolated_by_student(self):
        client_a = self.app.test_client()
        client_b = self.app.test_client()
        user_a = self.create_student(client_a, "student-a@example.com")
        user_b = self.create_student(client_b, "student-b@example.com")

        today = datetime.now(timezone.utc).date()
        yesterday = today - timedelta(days=1)
        last_week = today - timedelta(days=7)
        with database.get_connection() as connection:
            connection.executemany(
                "INSERT INTO tasks "
                "(title, user_id, due_date, priority, completed, created_at, completed_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    (
                        "A pending task",
                        user_a,
                        today.isoformat(),
                        "medium",
                        0,
                        f"{today.isoformat()}T08:00:00",
                        None,
                    ),
                    (
                        "A completed task",
                        user_a,
                        today.isoformat(),
                        "high",
                        1,
                        f"{today.isoformat()}T07:00:00",
                        f"{today.isoformat()}T09:00:00",
                    ),
                    (
                        "A prior task",
                        user_a,
                        yesterday.isoformat(),
                        "low",
                        1,
                        f"{last_week.isoformat()}T08:00:00",
                        f"{yesterday.isoformat()}T10:00:00",
                    ),
                    (
                        "B private task",
                        user_b,
                        today.isoformat(),
                        "high",
                        0,
                        f"{today.isoformat()}T08:00:00",
                        None,
                    ),
                ],
            )
            connection.executemany(
                "INSERT INTO moods (mood, note, user_id, created_at) "
                "VALUES (?, ?, ?, ?)",
                [
                    ("Okay", "private older reflection", user_a, f"{yesterday.isoformat()}T08:00:00"),
                    ("Good", "private latest reflection", user_a, f"{today.isoformat()}T08:00:00"),
                    ("Low", "another student's reflection", user_b, f"{today.isoformat()}T09:00:00"),
                ],
            )

        dashboard = client_a.get("/api/dashboard").json
        self.assertEqual(dashboard["tasks"]["total"], 3)
        self.assertEqual(dashboard["tasks"]["completed"], 2)
        self.assertEqual(dashboard["tasks"]["pending"], 1)
        self.assertEqual(dashboard["tasks"]["untracked"], 0)
        self.assertEqual(len(dashboard["tasks"]["today"]), 2)
        self.assertEqual(dashboard["task_count"], 3)
        self.assertEqual(dashboard["mood_checkin_count"], 2)
        self.assertEqual(dashboard["mood"]["latest"]["mood"], "Good")
        self.assertTrue(
            all("note" not in entry for entry in dashboard["mood"]["recent"])
        )
        self.assertEqual(dashboard["weekly_progress"]["total"], 2)
        self.assertEqual(dashboard["weekly_progress"]["tracked"], 2)
        self.assertEqual(dashboard["weekly_progress"]["untracked"], 0)
        self.assertEqual(dashboard["weekly_progress"]["completed"], 1)
        self.assertEqual(dashboard["weekly_progress"]["percentage"], 50)
        activity = dashboard["weekly_progress"]["daily_activity"]
        self.assertEqual(activity[-1], {"date": today.isoformat(), "completed": 1})
        self.assertEqual(activity[-2], {"date": yesterday.isoformat(), "completed": 1})
        self.assertEqual(sum(entry["completed"] for entry in activity), 2)
        self.assertNotIn(
            "B private task",
            [task["title"] for task in dashboard["tasks"]["today"]],
        )

        self.assertEqual(
            [task["title"] for task in client_a.get("/api/tasks").json["tasks"]],
            ["A pending task", "A completed task", "A prior task"],
        )
        self.assertEqual(
            client_a.get("/api/moods").json["moods"][0]["mood"],
            "Good",
        )

    def test_dashboard_uses_student_timezone_for_today_and_activity_labels(self):
        timezone_name = "Pacific/Kiritimati"
        student_timezone = ZoneInfo(timezone_name)
        now = datetime.now(timezone.utc)
        local_today = now.astimezone(student_timezone).date()
        user_id = self.create_student(self.client, "timezone@example.com")
        created_at = now.strftime("%Y-%m-%dT%H:%M:%S.%f")

        with database.get_connection() as connection:
            connection.execute(
                "INSERT INTO tasks "
                "(title, user_id, due_date, priority, completed, created_at, completed_at) "
                "VALUES (?, ?, ?, ?, 1, ?, ?)",
                (
                    "Local-day task",
                    user_id,
                    local_today.isoformat(),
                    "medium",
                    created_at,
                    created_at,
                ),
            )

        response = self.client.get(
            "/api/dashboard",
            headers={"X-Timezone": timezone_name},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [task["title"] for task in response.json["tasks"]["today"]],
            ["Local-day task"],
        )
        activity = response.json["weekly_progress"]["daily_activity"]
        self.assertEqual(
            activity[-1],
            {"date": local_today.isoformat(), "completed": 1},
        )

    def test_task_endpoints_require_authentication(self):
        client = self.app.test_client()
        token = self.csrf(client)
        headers = {"X-CSRF-Token": token}
        payload = {
            "title": "Protected task",
            "description": "Only authenticated students can create this.",
        }

        self.assertEqual(client.get("/api/tasks").status_code, 401)
        self.assertEqual(client.get("/api/tasks/1").status_code, 401)
        self.assertEqual(
            client.post("/api/tasks", json=payload, headers=headers).status_code,
            401,
        )
        self.assertEqual(
            client.put("/api/tasks/1", json=payload, headers=headers).status_code,
            401,
        )
        self.assertEqual(
            client.patch(
                "/api/tasks/1",
                json={"completed": True},
                headers=headers,
            ).status_code,
            401,
        )
        self.assertEqual(
            client.delete("/api/tasks/1", headers=headers).status_code,
            401,
        )

    def test_task_crud_validation_ownership_and_dashboard_sync(self):
        user_a = self.create_student(self.client, "task-owner@example.com")
        token = self.csrf(self.client)
        headers = {"X-CSRF-Token": token}
        today = datetime.now(timezone.utc).date().isoformat()
        task_payload = {
            "title": "Submit assignment",
            "description": "Finish the history report.",
            "due_date": today,
            "priority": "high",
            "user_id": 999999,
        }
        created = self.client.post(
            "/api/tasks",
            json=task_payload,
            headers=headers,
        )
        self.assertEqual(created.status_code, 201)
        task = created.json["task"]
        task_id = task["id"]
        self.assertEqual(task["description"], task_payload["description"])
        self.assertEqual(task["due_date"], today)
        self.assertEqual(task["priority"], "high")
        self.assertEqual(task["status"], "pending")
        self.assertFalse(task["completed"])
        self.assertNotIn("user_id", task)
        self.assertIsNotNone(task["updated_at"])

        detail = self.client.get(f"/api/tasks/{task_id}")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json["task"], task)
        self.assertEqual(self.client.get("/api/tasks/999999").status_code, 404)

        dashboard = self.client.get("/api/dashboard").json
        self.assertEqual(dashboard["tasks"]["total"], 1)
        self.assertEqual(dashboard["tasks"]["pending"], 1)
        self.assertEqual(dashboard["tasks"]["today"][0]["title"], task["title"])

        other_client = self.app.test_client()
        self.create_student(other_client, "other-owner@example.com")
        other_headers = {"X-CSRF-Token": self.csrf(other_client)}
        self.assertEqual(other_client.get("/api/tasks").json["tasks"], [])
        self.assertEqual(
            other_client.get(f"/api/tasks/{task_id}").status_code,
            404,
        )
        self.assertEqual(
            other_client.put(
                f"/api/tasks/{task_id}",
                json={"title": "Not yours"},
                headers=other_headers,
            ).status_code,
            404,
        )
        self.assertEqual(
            other_client.patch(
                f"/api/tasks/{task_id}",
                json={"completed": True},
                headers=other_headers,
            ).status_code,
            404,
        )
        self.assertEqual(
            other_client.delete(
                f"/api/tasks/{task_id}",
                headers=other_headers,
            ).status_code,
            404,
        )

        invalid_requests = [
            self.client.post(
                "/api/tasks",
                json={"title": " ", "description": ""},
                headers=headers,
            ),
            self.client.post(
                "/api/tasks",
                json={"title": "Bad date", "due_date": "tomorrow"},
                headers=headers,
            ),
            self.client.post(
                "/api/tasks",
                json={"title": "Bad priority", "priority": "urgent"},
                headers=headers,
            ),
            self.client.post(
                "/api/tasks",
                json={"title": "Bad status", "status": "in progress"},
                headers=headers,
            ),
            self.client.put(
                f"/api/tasks/{task_id}",
                json={
                    "title": "Bad edit",
                    "description": "x" * 2001,
                    "due_date": today,
                    "priority": "low",
                },
                headers=headers,
            ),
            self.client.put(
                f"/api/tasks/{task_id}",
                json={
                    "title": "Bad status",
                    "description": "",
                    "due_date": today,
                    "priority": "low",
                    "status": "in progress",
                },
                headers=headers,
            ),
        ]
        self.assertTrue(all(response.status_code == 400 for response in invalid_requests))

        with database.get_connection() as connection:
            connection.execute(
                "UPDATE tasks SET updated_at = '2000-01-01T00:00:00' WHERE id = ?",
                (task_id,),
            )
        updated = self.client.put(
            f"/api/tasks/{task_id}",
            json={
                "title": "Revised assignment",
                "description": "Updated report details.",
                "due_date": today,
                "priority": "low",
                "status": "completed",
            },
            headers=headers,
        )
        self.assertEqual(updated.status_code, 200)
        edited_task = updated.json["task"]
        self.assertEqual(edited_task["title"], "Revised assignment")
        self.assertEqual(edited_task["description"], "Updated report details.")
        self.assertEqual(edited_task["priority"], "low")
        self.assertEqual(edited_task["status"], "completed")
        self.assertTrue(edited_task["completed"])
        self.assertIsNotNone(edited_task["completed_at"])
        self.assertGreater(edited_task["updated_at"], "2000-01-01T00:00:00")

        dashboard = self.client.get("/api/dashboard").json
        self.assertEqual(dashboard["tasks"]["completed"], 1)
        self.assertEqual(dashboard["tasks"]["pending"], 0)
        self.assertEqual(
            dashboard["tasks"]["today"][0]["title"],
            "Revised assignment",
        )

        pending = self.client.patch(
            f"/api/tasks/{task_id}",
            json={"completed": False},
            headers=headers,
        )
        self.assertEqual(pending.status_code, 200)
        self.assertEqual(pending.json["task"]["status"], "pending")
        self.assertFalse(pending.json["task"]["completed"])
        self.assertIsNone(pending.json["task"]["completed_at"])

        deleted = self.client.delete(f"/api/tasks/{task_id}", headers=headers)
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(deleted.json, {"message": "Task deleted."})
        self.assertEqual(
            self.client.delete(f"/api/tasks/{task_id}", headers=headers).status_code,
            404,
        )
        dashboard = self.client.get("/api/dashboard").json
        self.assertEqual(dashboard["tasks"]["total"], 0)
        self.assertEqual(dashboard["tasks"]["today"], [])

        with database.get_connection() as connection:
            owner_id = connection.execute(
                "SELECT id FROM users WHERE email = ?",
                ("task-owner@example.com",),
            ).fetchone()["id"]
        self.assertEqual(owner_id, user_a)


if __name__ == "__main__":
    unittest.main()
