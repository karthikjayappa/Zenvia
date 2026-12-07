import sqlite3
import tempfile
import unittest
from pathlib import Path

import database

TEMP_DIRECTORY = tempfile.TemporaryDirectory()
database.DATABASE_PATH = Path(TEMP_DIRECTORY.name) / "test.db"

from app import create_app


class AuthenticationTests(unittest.TestCase):
    def setUp(self):
        database.DATABASE_PATH.unlink(missing_ok=True)
        connection = sqlite3.connect(database.DATABASE_PATH)
        try:
            connection.executescript(
                """
                CREATE TABLE tasks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now'))
                );
                CREATE TABLE moods (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    mood TEXT NOT NULL CHECK(mood IN ('Great', 'Good', 'Okay', 'Low', 'Stressed')),
                    note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 1000),
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now'))
                );
                INSERT INTO tasks (title) VALUES ('Legacy task');
                INSERT INTO moods (mood, note) VALUES ('Good', 'Legacy note');
                """
            )
        finally:
            connection.close()
        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "test-secret",
                "FRONTEND_ORIGINS": ("http://localhost:5173",),
            }
        )
        self.client = self.app.test_client()

    def csrf_token(self):
        response = self.client.get("/api/auth/csrf")
        self.assertEqual(response.status_code, 200)
        return response.json["csrf_token"]

    def register(self, email="student@example.com", password="safe-pass-123"):
        token = self.csrf_token()
        return self.client.post(
            "/api/auth/register",
            json={"name": "Student", "email": email, "password": password},
            headers={"X-CSRF-Token": token},
        )

    def login(self, email="student@example.com", password="safe-pass-123"):
        return self.client.post(
            "/api/auth/login",
            json={"email": email, "password": password},
            headers={"X-CSRF-Token": self.csrf_token()},
        )

    def test_registration_hashes_password_and_returns_public_user(self):
        csrf_response = self.client.get("/api/auth/csrf")
        self.assertIn("HttpOnly", csrf_response.headers["Set-Cookie"])
        self.assertIn("SameSite=Lax", csrf_response.headers["Set-Cookie"])
        response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["user"]["email"], "student@example.com")
        self.assertNotIn("password_hash", response.json["user"])

        with database.get_connection() as connection:
            row = connection.execute(
                "SELECT password_hash FROM users WHERE email = ?",
                ("student@example.com",),
            ).fetchone()
        self.assertNotEqual(row["password_hash"], "safe-pass-123")
        self.assertTrue(row["password_hash"].startswith("scrypt:"))

    def test_duplicate_email_is_case_insensitive_and_invalid_input_is_rejected(self):
        self.assertEqual(self.register().status_code, 201)
        duplicate = self.register(email="STUDENT@example.com")
        self.assertEqual(duplicate.status_code, 409)

        invalid = self.client.post(
            "/api/auth/register",
            json={"name": " ", "email": "not-an-email", "password": "short"},
            headers={"X-CSRF-Token": self.csrf_token()},
        )
        self.assertEqual(invalid.status_code, 400)

    def test_login_logout_and_protected_access(self):
        self.assertEqual(
            self.client.get("/api/tasks").status_code,
            401,
        )
        self.assertEqual(self.register().status_code, 201)

        failed_login = self.login(password="incorrect")
        self.assertEqual(failed_login.status_code, 401)
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me").json["user"]["name"], "Student")
        self.assertEqual(self.client.get("/api/dashboard").status_code, 200)
        self.assertEqual(self.client.get("/api/progress").status_code, 200)
        self.assertEqual(self.client.get("/api/focus").status_code, 200)

        response = self.client.post(
            "/api/auth/logout",
            headers={"X-CSRF-Token": self.csrf_token()},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/tasks").status_code, 401)

    def test_owned_tasks_and_moods_are_isolated_and_legacy_rows_preserved(self):
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.client.get("/api/tasks").json["tasks"], [])
        self.assertEqual(self.client.get("/api/moods").json["moods"], [])

        token = self.csrf_token()
        task = self.client.post(
            "/api/tasks",
            json={"title": "My task"},
            headers={"X-CSRF-Token": token},
        )
        mood = self.client.post(
            "/api/moods",
            json={"mood": "Great", "note": "Doing well"},
            headers={"X-CSRF-Token": token},
        )
        self.assertEqual(task.status_code, 201)
        self.assertEqual(mood.status_code, 201)

        self.client.post("/api/auth/logout", headers={"X-CSRF-Token": token})
        self.register(email="another@example.com")
        self.login(email="another@example.com")
        self.assertEqual(self.client.get("/api/tasks").json["tasks"], [])
        self.assertEqual(self.client.get("/api/moods").json["moods"], [])

        with database.get_connection() as connection:
            rows = connection.execute(
                "SELECT title, user_id, priority, completed, description, "
                "created_at, updated_at FROM tasks ORDER BY id"
            ).fetchall()
            mood_rows = connection.execute(
                "SELECT note, user_id FROM moods ORDER BY id"
            ).fetchall()
            foreign_keys_enabled = connection.execute("PRAGMA foreign_keys").fetchone()[0]
        self.assertEqual(rows[0]["title"], "Legacy task")
        self.assertIsNone(rows[0]["user_id"])
        self.assertIsNone(rows[0]["priority"])
        self.assertIsNone(rows[0]["completed"])
        self.assertEqual(rows[0]["description"], "")
        self.assertEqual(rows[0]["updated_at"], rows[0]["created_at"])
        self.assertEqual(rows[1]["title"], "My task")
        self.assertEqual(rows[1]["description"], "")
        self.assertIsNotNone(rows[1]["updated_at"])
        self.assertEqual(mood_rows[0]["note"], "Legacy note")
        self.assertIsNone(mood_rows[0]["user_id"])
        self.assertEqual(mood_rows[1]["note"], "Doing well")
        self.assertEqual(foreign_keys_enabled, 1)

    def test_mutations_require_csrf_and_cors_allows_configured_origin(self):
        self.assertEqual(self.register().status_code, 201)
        response = self.client.post(
            "/api/tasks",
            json={"title": "Missing token"},
        )
        self.assertEqual(response.status_code, 400)

        cors = self.client.get(
            "/api/auth/csrf",
            headers={"Origin": "http://localhost:5173"},
        )
        self.assertEqual(
            cors.headers["Access-Control-Allow-Origin"], "http://localhost:5173"
        )
        self.assertEqual(cors.headers["Access-Control-Allow-Credentials"], "true")


if __name__ == "__main__":
    unittest.main()
