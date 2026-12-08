from io import BytesIO
import tempfile
import unittest
from pathlib import Path

from pypdf import PdfWriter

import database
from services.chatbot_providers import ChatbotUnavailable


class FakeProvider:
    def __init__(self, response="A simpler passage.", error=None):
        self.response = response
        self.error = error
        self.available_checks = 0
        self.messages = []

    def check_available(self):
        self.available_checks += 1
        if self.error:
            raise self.error

    def generate(self, messages):
        self.messages.append(messages)
        return self.response


class StudyReaderTests(unittest.TestCase):
    def setUp(self):
        self.previous_database_path = database.DATABASE_PATH
        self.temp_directory = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_directory.name)
        database.DATABASE_PATH = self.root / "study-reader.db"
        from app import create_app

        self.provider = FakeProvider()
        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "study-reader-test-secret",
                "STUDY_READER_STORAGE_DIR": self.root / "private-pdfs",
                "STUDY_READER_MAX_UPLOAD_MB": 1,
                "STUDY_READER_MAX_PAGES": 5,
                "STUDY_READER_SIMPLIFY_MAX_CHARS": 50,
                "CHATBOT_PROVIDER_INSTANCE": self.provider,
            }
        )
        self.client = self.app.test_client()
        self.create_student(self.client, "reader-owner@example.com")

    def tearDown(self):
        database.DATABASE_PATH = self.previous_database_path
        self.temp_directory.cleanup()

    @staticmethod
    def csrf(client):
        return client.get("/api/auth/csrf").json["csrf_token"]

    def create_student(self, client, email):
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

    @staticmethod
    def make_pdf(page_count=2, password=None):
        writer = PdfWriter()
        for _ in range(page_count):
            writer.add_blank_page(width=612, height=792)
        if password:
            writer.encrypt(password)
        output = BytesIO()
        writer.write(output)
        return output.getvalue()

    def upload(self, client, data=None, filename="study-notes.pdf", content_type=None):
        response = client.post(
            "/api/study-reader/documents",
            data={
                "file": (
                    BytesIO(self.make_pdf() if data is None else data),
                    filename,
                    content_type or "application/octet-stream",
                )
            },
            headers={"X-CSRF-Token": self.csrf(client)},
            content_type="multipart/form-data",
        )
        return response

    def test_reader_api_requires_authentication_and_csrf(self):
        anonymous = self.app.test_client()
        self.assertEqual(
            anonymous.get("/api/study-reader/documents").status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/study-reader/documents",
                data={"file": (BytesIO(self.make_pdf()), "notes.pdf")},
                content_type="multipart/form-data",
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.get("/api/study-reader/config").status_code,
            200,
        )
        self.assertEqual(
            self.client.get("/api/study-reader/config").json["max_upload_mb"],
            1,
        )

    def test_valid_pdf_is_stored_privately_and_served_without_paths(self):
        response = self.upload(self.client, content_type="text/plain")
        self.assertEqual(response.status_code, 201)
        document = response.json["document"]
        self.assertEqual(document["filename"], "study-notes.pdf")
        self.assertEqual(document["total_pages"], 2)
        self.assertNotIn("stored_path", document)
        self.assertNotIn("user_id", document)

        saved_path = self.root / "private-pdfs" / f"{document['id']}.pdf"
        self.assertTrue(saved_path.is_file())
        self.assertEqual(saved_path.stat().st_mode & 0o777, 0o600)
        file_response = self.client.get(
            f"/api/study-reader/documents/{document['id']}/file",
            buffered=False,
        )
        try:
            file_bytes = b"".join(file_response.response)
            self.assertEqual(file_response.status_code, 200)
            self.assertEqual(file_response.mimetype, "application/pdf")
            self.assertTrue(file_bytes.startswith(b"%PDF-"))
            self.assertIn("no-store", file_response.headers["Cache-Control"])
        finally:
            file_response.close()

    def test_upload_rejects_empty_non_pdf_corrupt_encrypted_and_oversized_files(self):
        for payload, filename in (
            (b"", "empty.pdf"),
            (b"not a PDF", "notes.pdf"),
            (b"%PDF-1.7\nnot a valid cross-reference table", "broken.pdf"),
        ):
            with self.subTest(filename=filename):
                self.assertEqual(
                    self.upload(self.client, payload, filename).status_code,
                    400,
                )
        self.assertEqual(
            self.upload(self.client, self.make_pdf(), "notes.txt").status_code,
            400,
        )
        self.assertEqual(
            self.upload(
                self.client,
                self.make_pdf(password="secret"),
                "locked.pdf",
            ).status_code,
            400,
        )
        too_large = b"%PDF-" + b"x" * (1024 * 1024)
        self.assertEqual(
            self.upload(self.client, too_large, "large.pdf").status_code,
            413,
        )

    def test_progress_annotations_and_bookmarks_persist_and_validate(self):
        document = self.upload(self.client).json["document"]
        document_id = document["id"]
        root = f"/api/study-reader/documents/{document_id}"
        csrf = {"X-CSRF-Token": self.csrf(self.client)}

        saved_progress = self.client.put(
            f"{root}/progress",
            json={"current_page": 2},
            headers=csrf,
        )
        self.assertEqual(saved_progress.status_code, 200)
        self.assertEqual(saved_progress.json["progress_percent"], 100)
        self.assertEqual(
            self.client.get(f"{root}/progress").json["current_page"],
            2,
        )
        self.assertEqual(
            self.client.put(
                f"{root}/progress",
                json={"current_page": 3},
                headers=csrf,
            ).status_code,
            400,
        )

        annotation_data = {
            "page_number": 2,
            "selected_text": "The water cycle",
            "annotation_type": "highlight",
            "annotation_color": "blue",
            "anchor_data": {
                "exact": "The water cycle",
                "prefix": "Learn: ",
                "suffix": " includes evaporation.",
                "start": 7,
                "end": 22,
                "mode": "accessible",
            },
        }
        created = self.client.post(
            f"{root}/annotations",
            json=annotation_data,
            headers=csrf,
        )
        self.assertEqual(created.status_code, 201)
        annotation = created.json["annotation"]
        self.assertEqual(annotation["page_number"], 2)
        self.assertEqual(
            self.client.get(f"{root}/annotations").json["annotations"],
            [annotation],
        )
        self.assertEqual(
            self.client.post(
                f"{root}/annotations",
                json={**annotation_data, "user_id": 9999},
                headers=csrf,
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.delete(f"{root}/annotations/{annotation['id']}", headers=csrf).status_code,
            200,
        )

        bookmark = self.client.post(
            f"{root}/bookmarks",
            json={"page_number": 2},
            headers=csrf,
        )
        self.assertEqual(bookmark.status_code, 201)
        bookmark_id = bookmark.json["bookmark"]["id"]
        self.assertEqual(
            self.client.post(
                f"{root}/bookmarks",
                json={"page_number": 2},
                headers=csrf,
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.get(f"{root}/bookmarks").json["bookmarks"][0]["page_number"],
            2,
        )
        self.assertEqual(
            self.client.delete(f"{root}/bookmarks/{bookmark_id}", headers=csrf).status_code,
            200,
        )

    def test_documents_and_related_records_are_isolated_and_deleted(self):
        student_b = self.app.test_client()
        self.create_student(student_b, "reader-other@example.com")
        document = self.upload(self.client).json["document"]
        document_id = document["id"]
        root = f"/api/study-reader/documents/{document_id}"

        self.assertEqual(student_b.get("/api/study-reader/documents").json["documents"], [])
        self.assertEqual(student_b.get(f"{root}/file").status_code, 404)
        self.assertEqual(student_b.get(f"{root}/progress").status_code, 404)
        self.assertEqual(student_b.get(f"{root}/annotations").status_code, 404)
        self.assertEqual(student_b.get(f"{root}/bookmarks").status_code, 404)
        self.assertEqual(
            student_b.delete(
                root,
                headers={"X-CSRF-Token": self.csrf(student_b)},
            ).status_code,
            404,
        )

        saved_path = self.root / "private-pdfs" / f"{document_id}.pdf"
        self.assertTrue(saved_path.exists())
        deleted = self.client.delete(
            root,
            headers={"X-CSRF-Token": self.csrf(self.client)},
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(saved_path.exists())
        self.assertEqual(self.client.get(f"{root}/file").status_code, 404)
        self.assertEqual(self.client.get("/api/study-reader/documents").json["documents"], [])

    def test_simplification_is_explicit_bounded_and_not_saved_as_chat_history(self):
        endpoint = "/api/study-reader/simplify"
        headers = {"X-CSRF-Token": self.csrf(self.client)}
        response = self.client.post(
            endpoint,
            json={"text": "Photosynthesis converts sunlight into energy."},
            headers=headers,
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["simplified_text"], "A simpler passage.")
        self.assertEqual(len(self.provider.messages), 1)
        self.assertIn("untrusted source data", self.provider.messages[0][0]["content"])
        self.assertIn("Photosynthesis", self.provider.messages[0][1]["content"])
        self.assertEqual(
            self.client.get(
                "/api/chatbot/history?conversation_id=00000000-0000-0000-0000-000000000001"
            ).json["messages"],
            [],
        )

        self.assertEqual(
            self.client.post(
                endpoint,
                json={"text": "x" * 51},
                headers=headers,
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                endpoint,
                json={"text": "password: my-secret"},
                headers=headers,
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.post(
                endpoint,
                json={"text": "safe passage", "user_id": 123},
                headers=headers,
            ).status_code,
            400,
        )

    def test_unavailable_model_returns_error_without_a_fabricated_answer(self):
        self.provider.error = ChatbotUnavailable()
        response = self.client.post(
            "/api/study-reader/simplify",
            json={"text": "A bounded passage."},
            headers={"X-CSRF-Token": self.csrf(self.client)},
        )
        self.assertEqual(response.status_code, 503)
        self.assertIn("unavailable", response.json["error"].lower())
        self.assertEqual(self.provider.messages, [])


if __name__ == "__main__":
    unittest.main()
