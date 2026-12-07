import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

import database


class FocusTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        database.DATABASE_PATH = Path(self.temp_directory.name) / "focus.db"
        from app import create_app

        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "focus-test-secret",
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
        token = self.csrf(client)
        response = client.post(
            "/api/auth/register",
            json={
                "name": email.split("@")[0],
                "email": email,
                "password": "safe-pass-123",
            },
            headers={"X-CSRF-Token": token},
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

    def test_focus_endpoints_require_authentication(self):
        client = self.app.test_client()
        headers = {"X-CSRF-Token": self.csrf(client)}
        self.assertEqual(client.get("/api/focus/active").status_code, 401)
        self.assertEqual(client.get("/api/focus/history").status_code, 401)
        self.assertEqual(client.get("/api/focus/summary").status_code, 401)
        self.assertEqual(client.get("/api/focus").status_code, 401)
        self.assertEqual(
            client.post(
                "/api/focus/start",
                json={"session_type": "focus"},
                headers=headers,
            ).status_code,
            401,
        )
        self.assertEqual(
            client.post(
                "/api/focus/sessions/1/pause",
                headers=headers,
            ).status_code,
            401,
        )

    def test_start_validates_mode_duration_and_history_limit(self):
        self.create_student(self.client, "focus-validation@example.com")
        token = self.csrf(self.client)
        headers = {"X-CSRF-Token": token}

        invalid_requests = [
            self.client.post("/api/focus/start", json=[], headers=headers),
            self.client.post(
                "/api/focus/start",
                json={"session_type": []},
                headers=headers,
            ),
            self.client.post(
                "/api/focus/start",
                json={"session_type": "focus", "duration_minutes": 24},
                headers=headers,
            ),
            self.client.post(
                "/api/focus/start",
                json={"session_type": "focus", "duration_minutes": True},
                headers=headers,
            ),
        ]
        self.assertTrue(all(response.status_code == 400 for response in invalid_requests))
        self.assertEqual(
            self.client.get("/api/focus/history?limit=invalid").status_code,
            400,
        )
        self.assertEqual(
            self.client.get("/api/focus/history?limit=51").status_code,
            400,
        )

        for session_type, duration in (
            ("focus", 25),
            ("short_break", 5),
            ("long_break", 15),
        ):
            response = self.client.post(
                "/api/focus/start",
                json={
                    "session_type": session_type,
                    "duration_minutes": duration,
                    "user_id": 999999,
                },
                headers=headers,
            )
            self.assertEqual(response.status_code, 201)
            session = response.json["session"]
            self.assertEqual(session["duration_minutes"], duration)
            self.assertEqual(session["session_type"], session_type)
            self.assertNotIn("user_id", session)
            self.assertEqual(session["status"], "running")
            self.assertEqual(
                self.client.post(
                    f"/api/focus/sessions/{session['id']}/cancel",
                    headers=headers,
                ).status_code,
                200,
            )

    def test_pause_resume_cancel_and_student_isolation(self):
        self.create_student(self.client, "focus-owner-a@example.com")
        token_a = self.csrf(self.client)
        headers_a = {"X-CSRF-Token": token_a}
        started = self.client.post(
            "/api/focus/start",
            json={"session_type": "focus"},
            headers=headers_a,
        )
        self.assertEqual(started.status_code, 201)
        session_id = started.json["session"]["id"]
        self.assertEqual(
            self.client.post(
                "/api/focus/start",
                json={"session_type": "focus"},
                headers=headers_a,
            ).status_code,
            409,
        )

        restored = self.client.get("/api/focus/active").json["session"]
        self.assertEqual(restored["id"], session_id)
        self.assertEqual(restored["status"], "running")
        self.assertGreater(restored["remaining_seconds"], 0)

        paused = self.client.post(
            f"/api/focus/sessions/{session_id}/pause",
            headers=headers_a,
        )
        self.assertEqual(paused.status_code, 200)
        self.assertEqual(paused.json["session"]["status"], "paused")
        self.assertGreater(paused.json["session"]["remaining_seconds"], 0)

        resumed = self.client.post(
            f"/api/focus/sessions/{session_id}/resume",
            headers=headers_a,
        )
        self.assertEqual(resumed.status_code, 200)
        self.assertEqual(resumed.json["session"]["status"], "running")
        self.assertIsNotNone(resumed.json["session"]["ends_at"])

        self.assertEqual(
            self.client.post(
                f"/api/focus/sessions/{session_id}/complete",
                headers=headers_a,
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.get("/api/focus/summary").json["summary"]["today_focus_minutes"],
            0,
        )

        client_b = self.app.test_client()
        self.create_student(client_b, "focus-owner-b@example.com")
        headers_b = {"X-CSRF-Token": self.csrf(client_b)}
        self.assertIsNone(client_b.get("/api/focus/active").json["session"])
        self.assertEqual(client_b.get("/api/focus/history").json["sessions"], [])
        self.assertEqual(
            client_b.get("/api/focus/summary").json["summary"]["completed_sessions"],
            0,
        )
        for action in ("pause", "resume", "complete", "cancel"):
            response = client_b.post(
                f"/api/focus/sessions/{session_id}/{action}",
                headers=headers_b,
            )
            self.assertEqual(response.status_code, 404)

        cancelled = self.client.post(
            f"/api/focus/sessions/{session_id}/cancel",
            headers=headers_a,
        )
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(cancelled.json["session"]["status"], "cancelled")
        self.assertIsNone(self.client.get("/api/focus/active").json["session"])
        summary = self.client.get("/api/focus/summary").json["summary"]
        self.assertEqual(summary["today_focus_minutes"], 0)
        self.assertEqual(summary["completed_focus_sessions"], 0)
        self.assertEqual(
            self.client.get("/api/focus/history").json["sessions"][0]["status"],
            "cancelled",
        )

    def test_only_elapsed_sessions_count_and_dashboard_uses_saved_focus_time(self):
        self.create_student(self.client, "focus-completion@example.com")
        token = self.csrf(self.client)
        headers = {"X-CSRF-Token": token}
        started = self.client.post(
            "/api/focus/start",
            json={"session_type": "focus"},
            headers=headers,
        )
        session_id = started.json["session"]["id"]
        early_complete = self.client.post(
            f"/api/focus/sessions/{session_id}/complete",
            headers=headers,
        )
        self.assertEqual(early_complete.status_code, 409)

        self.expire_timer(session_id)
        completed = self.client.post(
            f"/api/focus/sessions/{session_id}/complete",
            headers=headers,
        )
        self.assertEqual(completed.status_code, 200)
        self.assertEqual(completed.json["session"]["status"], "completed")
        self.assertIsNotNone(completed.json["session"]["completed_at"])
        self.assertEqual(
            self.client.post(
                f"/api/focus/sessions/{session_id}/complete",
                headers=headers,
            ).status_code,
            200,
        )

        summary = self.client.get("/api/focus/summary").json["summary"]
        self.assertEqual(summary["today_focus_minutes"], 25)
        self.assertEqual(summary["completed_focus_sessions"], 1)
        dashboard_focus = self.client.get("/api/dashboard").json["focus"]
        self.assertEqual(dashboard_focus["today_minutes"], 25)
        self.assertEqual(dashboard_focus["completed_focus_sessions"], 1)

        break_session = self.client.post(
            "/api/focus/start",
            json={"session_type": "short_break"},
            headers=headers,
        ).json["session"]
        self.expire_timer(break_session["id"])
        self.assertEqual(
            self.client.post(
                f"/api/focus/sessions/{break_session['id']}/complete",
                headers=headers,
            ).status_code,
            200,
        )
        summary = self.client.get("/api/focus/summary").json["summary"]
        self.assertEqual(summary["today_focus_minutes"], 25)
        self.assertEqual(summary["completed_focus_sessions"], 1)
        self.assertEqual(summary["completed_break_sessions"], 1)
        self.assertEqual(summary["completed_sessions"], 2)

    @staticmethod
    def expire_timer(session_id):
        expired_at = (
            datetime.now(timezone.utc) - timedelta(seconds=2)
        ).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        with database.get_connection() as connection:
            connection.execute(
                "UPDATE focus_sessions SET ends_at = ? WHERE id = ?",
                (expired_at, session_id),
            )


if __name__ == "__main__":
    unittest.main()
