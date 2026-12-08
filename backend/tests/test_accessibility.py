import tempfile
import unittest
from pathlib import Path

import database


class AccessibilityPreferenceApiTests(unittest.TestCase):
    def setUp(self):
        self.previous_database_path = database.DATABASE_PATH
        self.temp_directory = tempfile.TemporaryDirectory()
        database.DATABASE_PATH = Path(self.temp_directory.name) / "accessibility.db"
        from app import create_app

        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "accessibility-test-secret",
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        database.DATABASE_PATH = self.previous_database_path
        self.temp_directory.cleanup()

    @staticmethod
    def csrf(client):
        return client.get("/api/auth/csrf").json["csrf_token"]

    def register_and_login(self, client, email):
        client.post(
            "/api/auth/register",
            json={
                "name": email.split("@")[0],
                "email": email,
                "password": "safe-pass-123",
            },
            headers={"X-CSRF-Token": self.csrf(client)},
        )
        response = client.post(
            "/api/auth/login",
            json={"email": email, "password": "safe-pass-123"},
            headers={"X-CSRF-Token": self.csrf(client)},
        )
        self.assertEqual(response.status_code, 200)
        return response.json["user"]["id"]

    def test_preferences_require_authenticated_session_and_csrf(self):
        self.assertEqual(
            self.client.get("/api/accessibility/preferences").status_code,
            401,
        )
        self.register_and_login(self.client, "accessibility-auth@example.com")
        self.assertEqual(
            self.client.patch(
                "/api/accessibility/preferences",
                json={"font_size": "large"},
            ).status_code,
            400,
        )

    def test_defaults_are_safe_and_saved_preferences_restore(self):
        self.register_and_login(self.client, "accessibility-save@example.com")
        endpoint = "/api/accessibility/preferences"
        defaults = self.client.get(endpoint).json["preferences"]
        self.assertEqual(
            defaults,
            {
                "font_size": "normal",
                "high_contrast": False,
                "distraction_free": False,
                "simplified_reading": False,
            },
        )

        updated = self.client.patch(
            endpoint,
            json={
                "font_size": "extra-large",
                "high_contrast": True,
                "distraction_free": True,
                "simplified_reading": True,
            },
            headers={"X-CSRF-Token": self.csrf(self.client)},
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(self.client.get(endpoint).json["preferences"], updated.json["preferences"])

    def test_preferences_are_isolated_and_frontend_cannot_choose_owner(self):
        student_a = self.app.test_client()
        student_b = self.app.test_client()
        student_a_id = self.register_and_login(student_a, "accessibility-a@example.com")
        student_b_id = self.register_and_login(student_b, "accessibility-b@example.com")
        endpoint = "/api/accessibility/preferences"

        changed = student_a.patch(
            endpoint,
            json={"font_size": "large"},
            headers={"X-CSRF-Token": self.csrf(student_a)},
        )
        forged = student_b.patch(
            endpoint,
            json={"font_size": "small", "user_id": student_a_id},
            headers={"X-CSRF-Token": self.csrf(student_b)},
        )

        self.assertEqual(changed.status_code, 200)
        self.assertEqual(forged.status_code, 400)
        self.assertNotEqual(student_a_id, student_b_id)
        self.assertEqual(
            student_a.get(endpoint).json["preferences"]["font_size"],
            "large",
        )
        self.assertEqual(
            student_b.get(endpoint).json["preferences"]["font_size"],
            "normal",
        )

    def test_invalid_font_sizes_and_boolean_types_are_rejected(self):
        self.register_and_login(self.client, "accessibility-invalid@example.com")
        endpoint = "/api/accessibility/preferences"
        csrf = {"X-CSRF-Token": self.csrf(self.client)}

        for preferences in (
            {"font_size": "huge"},
            {"font_size": []},
            {"high_contrast": "true"},
            {"high_contrast": 1},
            {},
        ):
            with self.subTest(preferences=preferences):
                response = self.client.patch(
                    endpoint,
                    json=preferences,
                    headers=csrf,
                )
                self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
