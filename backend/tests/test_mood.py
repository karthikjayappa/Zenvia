import tempfile
import unittest
from pathlib import Path

import database


class MoodApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        database.DATABASE_PATH = Path(self.temp_directory.name) / "mood.db"
        from app import create_app

        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "mood-test-secret",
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

    def post_mood(self, client, payload):
        return client.post(
            "/api/moods",
            json=payload,
            headers={"X-CSRF-Token": self.csrf(client)},
        )

    def test_authentication_and_mood_validation(self):
        client = self.app.test_client()
        self.assertEqual(client.get("/api/moods").status_code, 401)
        self.assertEqual(
            self.post_mood(client, {"mood": "Great"}).status_code,
            401,
        )

        self.create_student(self.client, "mood-validation@example.com")
        for payload in (
            [],
            {"mood": "Happy"},
            {"mood": "Great", "note": None},
            {"mood": "Good", "note": "x" * 1001},
        ):
            with self.subTest(payload=str(payload)[:40]):
                self.assertEqual(self.post_mood(self.client, payload).status_code, 400)

        response = self.post_mood(
            self.client,
            {"mood": "Okay", "note": "x" * 1000},
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(response.json["mood"]["note"]), 1000)

    def test_all_moods_optional_reflections_and_multiple_daily_checkins(self):
        self.create_student(self.client, "mood-history@example.com")
        labels = ["Great", "Good", "Okay", "Low", "Stressed"]
        for index, mood in enumerate(labels):
            response = self.post_mood(
                self.client,
                {"mood": mood, "note": "A reflection" if index == 1 else ""},
            )
            self.assertEqual(response.status_code, 201)

        moods = self.client.get("/api/moods").json["moods"]
        self.assertEqual([entry["mood"] for entry in moods], list(reversed(labels)))
        self.assertEqual(moods[3]["note"], "A reflection")
        self.assertEqual(moods[0]["note"], "")

    def test_moods_and_dashboard_are_student_scoped_and_reflections_stay_private(self):
        client_a = self.app.test_client()
        client_b = self.app.test_client()
        self.create_student(client_a, "mood-a@example.com")
        self.create_student(client_b, "mood-b@example.com")

        created = self.post_mood(
            client_a,
            {
                "mood": "Good",
                "note": "Private reflection for student A",
                "user_id": 999999,
            },
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json["mood"]["note"], "Private reflection for student A")
        self.assertEqual(client_b.get("/api/moods").json["moods"], [])

        dashboard = client_a.get("/api/dashboard")
        self.assertEqual(dashboard.status_code, 200)
        self.assertEqual(dashboard.json["mood"]["latest"]["mood"], "Good")
        self.assertNotIn("note", dashboard.json["mood"]["latest"])
        self.assertNotIn("note", dashboard.json["mood"]["recent"][0])
        self.assertIsNone(client_b.get("/api/dashboard").json["mood"]["latest"])


if __name__ == "__main__":
    unittest.main()
