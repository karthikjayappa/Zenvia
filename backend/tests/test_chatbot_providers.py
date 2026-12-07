import json
import socket
import unittest
from io import BytesIO
from unittest.mock import patch

from services.chatbot_providers import (
    ChatbotTimeout,
    ChatbotUnavailable,
    OllamaProvider,
)


class OllamaProviderTests(unittest.TestCase):
    def setUp(self):
        self.provider = OllamaProvider(
            "http://127.0.0.1:11434",
            "llama3.2:3b",
            2,
        )

    def test_requires_the_configured_model_to_be_available(self):
        body = json.dumps({"models": [{"name": "other-model:latest"}]}).encode()
        with patch("urllib.request.urlopen", return_value=BytesIO(body)):
            with self.assertRaises(ChatbotUnavailable):
                self.provider.check_available()

    def test_maps_connection_timeout_to_a_clear_provider_error(self):
        with patch("urllib.request.urlopen", side_effect=socket.timeout()):
            with self.assertRaises(ChatbotTimeout):
                self.provider.check_available()

    def test_safety_classification_uses_structured_json_and_only_current_message(self):
        body = json.dumps(
            {"message": {"content": '{"risk_level":"none"}'}}
        ).encode()
        with patch("urllib.request.urlopen", return_value=BytesIO(body)) as request:
            risk = self.provider.classify_safety("I have exams tomorrow.")

        self.assertEqual(risk, "none")
        payload = json.loads(request.call_args.args[0].data)
        self.assertEqual(payload["format"]["required"], ["risk_level"])
        self.assertEqual(
            payload["format"]["properties"]["risk_level"]["enum"],
            ["none", "concerning", "immediate"],
        )
        self.assertEqual(
            payload["messages"][1]["content"],
            "I have exams tomorrow.",
        )
        self.assertEqual(len(payload["messages"]), 2)


if __name__ == "__main__":
    unittest.main()
