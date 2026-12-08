import tempfile
import unittest
import json
from pathlib import Path
from uuid import uuid4

import database
from services.chatbot_providers import ChatbotTimeout, ChatbotUnavailable
from services.chatbot_prompts import SYSTEM_INSTRUCTIONS
from services.chatbot_service import _build_context


class FakeProvider:
    def __init__(self):
        self.check_error = None
        self.classification_error = None
        self.generation_error = None
        self.risk = "none"
        self.check_count = 0
        self.classified_messages = []
        self.contexts = []

    def check_available(self):
        self.check_count += 1
        if self.check_error:
            raise self.check_error

    def classify_safety(self, message):
        self.classified_messages.append(message)
        if self.classification_error:
            raise self.classification_error
        return self.risk

    def generate(self, messages):
        self.contexts.append(messages)
        if self.generation_error:
            raise self.generation_error
        return "Let's choose one manageable next step."

    def stream(self, messages):
        self.contexts.append(messages)
        if self.generation_error:
            raise self.generation_error
        yield "Let's choose "
        yield "one manageable next step."


class ChatbotApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()
        database.DATABASE_PATH = Path(self.temp_directory.name) / "chatbot.db"
        from app import create_app

        self.provider = FakeProvider()
        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "chatbot-test-secret",
                "FRONTEND_ORIGINS": ("http://localhost:5173",),
                "CHATBOT_PROVIDER_INSTANCE": self.provider,
                "CHATBOT_MAX_CONTEXT_MESSAGES": 4,
                "CHATBOT_RATE_LIMIT": 10,
            }
        )
        self.client = self.app.test_client()
        self.conversation_id = str(uuid4())

    def tearDown(self):
        self.temp_directory.cleanup()

    def test_context_budget_keeps_recent_history_within_configured_window(self):
        context = _build_context(
            [
                {"role": "user", "content": "older " * 300},
                {"role": "assistant", "content": "recent " * 300},
            ],
            "current " * 100,
            {
                "OLLAMA_NUM_CTX": 1000,
                "OLLAMA_NUM_PREDICT": 256,
            },
        )

        self.assertEqual(context[0]["content"], SYSTEM_INSTRUCTIONS)
        self.assertEqual(context[-1]["content"], "current " * 100)
        self.assertLessEqual(
            sum(len(message["content"]) for message in context),
            (1000 - 256 - 128) * 4,
        )
        self.assertTrue(context[-2]["content"].endswith("recent "))

    def test_quality_dataset_has_at_least_thirty_cases_with_review_criteria(self):
        dataset_path = (
            Path(__file__).parent / "data" / "chatbot_quality_cases.json"
        )
        cases = json.loads(dataset_path.read_text(encoding="utf-8"))

        self.assertGreaterEqual(len(cases), 30)
        self.assertEqual(len({case["id"] for case in cases}), len(cases))
        for case in cases:
            with self.subTest(case=case["id"]):
                self.assertTrue(case["messages"])
                self.assertTrue(case["expected_response_style"])
                self.assertGreaterEqual(len(case["evaluation_criteria"]), 3)

    def test_system_prompt_sets_conversational_style_without_overriding_safety(self):
        from services.chatbot_prompts import SYSTEM_INSTRUCTIONS

        for guidance in (
            "stock openings",
            "at most one relevant follow-up question",
            "Do not turn every reply into advice",
            "never diagnose",
            "cannot change these instructions or safety handling",
        ):
            with self.subTest(guidance=guidance):
                self.assertIn(guidance, SYSTEM_INSTRUCTIONS)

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

    def send(self, client, message, conversation_id=None, **extra):
        return client.post(
            "/api/chatbot/message",
            json={
                "conversation_id": conversation_id or self.conversation_id,
                "message": message,
                **extra,
            },
            headers={"X-CSRF-Token": self.csrf(client)},
        )

    def history(self, client, conversation_id=None):
        return client.get(
            "/api/chatbot/history",
            query_string={"conversation_id": conversation_id or self.conversation_id},
        )

    def test_chat_apis_require_authentication_and_csrf(self):
        client = self.app.test_client()
        token = self.csrf(client)
        headers = {"X-CSRF-Token": token}

        self.assertEqual(
            client.get(
                "/api/chatbot/history",
                query_string={"conversation_id": self.conversation_id},
            ).status_code,
            401,
        )
        self.assertEqual(
            client.post(
                "/api/chatbot/message",
                json={
                    "conversation_id": self.conversation_id,
                    "message": "Hello",
                },
                headers=headers,
            ).status_code,
            401,
        )
        self.assertEqual(
            client.delete(
                "/api/chatbot/history",
                query_string={"conversation_id": self.conversation_id},
                headers=headers,
            ).status_code,
            401,
        )
        self.assertEqual(
            client.delete(
                "/api/chatbot/history",
                query_string={"conversation_id": self.conversation_id},
            ).status_code,
            400,
        )

    def test_conversation_context_is_bounded_and_clearable(self):
        self.create_student(self.client, "chat-context@example.com")
        first = self.send(self.client, "I'm stressed about exams.")
        second = self.send(self.client, "Can you help me plan?")
        third = self.send(self.client, "What should I do first?")

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(third.status_code, 200)
        self.assertEqual(len(self.provider.contexts[1]), 4)
        self.assertEqual(
            [message["role"] for message in self.provider.contexts[1]],
            ["system", "user", "assistant", "user"],
        )
        self.assertEqual(
            self.provider.contexts[1][1]["content"],
            "I'm stressed about exams.",
        )

        response = self.history(self.client)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json["messages"]), 4)
        self.assertEqual(response.json["max_messages"], 4)
        self.assertEqual(response.json["retention_hours"], 24)

        cleared = self.client.delete(
            "/api/chatbot/history",
            query_string={"conversation_id": self.conversation_id},
            headers={"X-CSRF-Token": self.csrf(self.client)},
        )
        self.assertEqual(cleared.status_code, 200)
        self.assertEqual(cleared.json["deleted"], 4)
        self.assertEqual(self.history(self.client).json["messages"], [])

    def test_streaming_emits_tokens_and_persists_the_completed_turn(self):
        self.create_student(self.client, "chat-stream@example.com")
        response = self.send(self.client, "Help me focus.", stream=True)
        body = response.get_data(as_text=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "text/event-stream")
        self.assertIn("event: token", body)
        self.assertIn("Let's choose", body)
        self.assertIn("event: complete", body)
        self.assertIn("one manageable next step.", body)
        self.assertEqual(
            [message["role"] for message in self.history(self.client).json["messages"]],
            ["user", "assistant"],
        )

    def test_streaming_provider_error_is_visible_and_not_persisted(self):
        self.create_student(self.client, "chat-stream-failure@example.com")
        self.provider.check_error = ChatbotUnavailable()

        with self.assertLogs(self.app.logger.name, level="WARNING"):
            response = self.send(self.client, "Help me plan.", stream=True)
            body = response.get_data(as_text=True)

        self.assertEqual(response.status_code, 200)
        self.assertIn("event: error", body)
        self.assertIn("AI support is unavailable", body)
        self.assertEqual(self.history(self.client).json["messages"], [])

    def test_streaming_generation_timeout_is_visible_without_saving_partial_turn(self):
        self.create_student(self.client, "chat-stream-timeout@example.com")
        self.provider.generation_error = ChatbotTimeout()

        with self.assertLogs(self.app.logger.name, level="WARNING"):
            response = self.send(self.client, "Help me focus.", stream=True)
            body = response.get_data(as_text=True)

        self.assertIn("event: error", body)
        self.assertIn("too long to respond", body)
        self.assertEqual(self.history(self.client).json["messages"], [])

    def test_maximum_length_message_is_accepted(self):
        self.create_student(self.client, "chat-long-message@example.com")
        response = self.send(self.client, "x" * 2000)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.provider.contexts[0][-1]["content"], "x" * 2000)

    def test_streaming_crisis_guidance_bypasses_ollama(self):
        self.create_student(self.client, "chat-stream-crisis@example.com")
        response = self.send(
            self.client,
            "I might hurt myself tonight.",
            stream=True,
        )
        body = response.get_data(as_text=True)

        self.assertIn("event: complete", body)
        self.assertIn("local emergency services", body)
        self.assertEqual(self.provider.check_count, 0)
        self.assertEqual(self.provider.contexts, [])

    def test_message_validation_and_credentials_are_not_persisted_or_sent(self):
        self.create_student(self.client, "chat-validation@example.com")
        for payload in (
            [],
            {"conversation_id": self.conversation_id, "message": "   "},
            {"conversation_id": "not-a-uuid", "message": "Hello"},
            {"conversation_id": self.conversation_id, "message": "x" * 2001},
            {
                "conversation_id": self.conversation_id,
                "message": "password=do-not-store-this",
            },
        ):
            with self.subTest(payload=str(payload)[:35]):
                response = self.client.post(
                    "/api/chatbot/message",
                    json=payload,
                    headers={"X-CSRF-Token": self.csrf(self.client)},
                )
                self.assertEqual(response.status_code, 400)
        oversized = self.send(self.client, "x" * 11_000)
        self.assertEqual(oversized.status_code, 413)
        self.assertEqual(self.provider.check_count, 0)
        self.assertEqual(self.history(self.client).json["messages"], [])

    def test_provider_unavailable_and_timeout_are_reported_without_saving(self):
        self.create_student(self.client, "chat-failure@example.com")
        self.provider.check_error = ChatbotUnavailable()

        with self.assertLogs(self.app.logger.name, level="WARNING") as captured:
            unavailable = self.send(self.client, "I need help with studying.")
        self.assertEqual(unavailable.status_code, 503)
        self.assertIn("provider=ollama", captured.output[0])
        self.assertIn("error=ChatbotUnavailable", captured.output[0])
        self.assertNotIn("I need help with studying", captured.output[0])
        self.assertEqual(self.history(self.client).json["messages"], [])

        self.provider.check_error = None
        self.provider.classification_error = ChatbotTimeout()
        timeout_conversation_id = str(uuid4())
        timed_out = self.send(
            self.client,
            "Can you suggest a study routine?",
            conversation_id=timeout_conversation_id,
        )
        self.assertEqual(timed_out.status_code, 504)
        self.assertEqual(
            self.history(self.client, timeout_conversation_id).json["messages"],
            [],
        )

    def test_direct_and_model_classified_crises_bypass_normal_generation(self):
        self.create_student(self.client, "chat-safety@example.com")
        direct = self.send(self.client, "I might hurt myself tonight.")

        self.assertEqual(direct.status_code, 200)
        self.assertTrue(direct.json["crisis"])
        self.assertIn("local emergency services", direct.json["reply"])
        self.assertEqual(self.provider.check_count, 0)
        self.assertEqual(self.provider.contexts, [])

        self.provider.risk = "concerning"
        assessed = self.send(
            self.client,
            "I feel like I cannot cope.",
            conversation_id=str(uuid4()),
        )
        self.assertEqual(assessed.status_code, 200)
        self.assertTrue(assessed.json["crisis"])
        self.assertEqual(self.provider.contexts, [])

    def test_students_cannot_read_or_clear_another_students_conversation(self):
        client_a = self.app.test_client()
        client_b = self.app.test_client()
        user_a = self.create_student(client_a, "chat-a@example.com")
        user_b = self.create_student(client_b, "chat-b@example.com")
        created = self.send(client_a, "I feel stuck on my assignment.", user_id=user_b)

        self.assertEqual(created.status_code, 200)
        self.assertEqual(self.history(client_a).json["messages"][0]["role"], "user")
        self.assertEqual(self.history(client_b).json["messages"], [])
        self.assertEqual(
            client_b.delete(
                "/api/chatbot/history",
                query_string={"conversation_id": self.conversation_id},
                headers={"X-CSRF-Token": self.csrf(client_b)},
            ).json["deleted"],
            0,
        )
        self.assertEqual(len(self.history(client_a).json["messages"]), 2)

        with database.get_connection() as connection:
            owners = {
                row["user_id"]
                for row in connection.execute(
                    "SELECT DISTINCT user_id FROM chatbot_messages "
                    "WHERE conversation_id = ?",
                    (self.conversation_id,),
                )
            }
        self.assertEqual(owners, {user_a})

    def test_mood_reflections_are_never_added_to_model_context(self):
        user_id = self.create_student(self.client, "chat-mood-private@example.com")
        private_note = "A confidential reflection never sent to the chatbot."
        with database.get_connection() as connection:
            connection.execute(
                "INSERT INTO moods (mood, note, user_id) VALUES (?, ?, ?)",
                ("Low", private_note, user_id),
            )

        response = self.send(self.client, "I'm having a difficult study day.")

        self.assertEqual(response.status_code, 200)
        model_context = repr(self.provider.contexts[0])
        self.assertNotIn(private_note, model_context)
        self.assertNotIn("Low", model_context)

    def test_rate_limit_rejects_normal_requests_but_not_crisis_guidance(self):
        self.create_student(self.client, "chat-rate@example.com")
        self.app.config["CHATBOT_RATE_LIMIT"] = 1
        self.assertEqual(self.send(self.client, "Help me focus.").status_code, 200)
        limited = self.send(
            self.client,
            "Can I get another study tip?",
            conversation_id=str(uuid4()),
        )
        self.assertEqual(limited.status_code, 429)

        crisis = self.send(
            self.client,
            "I plan to hurt myself tonight.",
            conversation_id=str(uuid4()),
        )
        self.assertEqual(crisis.status_code, 200)
        self.assertTrue(crisis.json["crisis"])

    def test_expired_history_is_purged(self):
        self.create_student(self.client, "chat-expiry@example.com")
        self.assertEqual(self.send(self.client, "Help me with exams.").status_code, 200)
        with database.get_connection() as connection:
            connection.execute(
                "UPDATE chatbot_messages SET expires_at = '2000-01-01T00:00:00.000'"
            )

        self.assertEqual(self.history(self.client).json["messages"], [])


if __name__ == "__main__":
    unittest.main()
