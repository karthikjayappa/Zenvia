import json
import socket
import unittest
import urllib.error
from io import BytesIO
from unittest.mock import patch

from services.chatbot_providers import (
    ChatbotTimeout,
    ChatbotUnavailable,
    OllamaProvider,
    create_chat_provider,
)


class OllamaProviderTests(unittest.TestCase):
    def setUp(self):
        self.provider = OllamaProvider(
            "http://127.0.0.1:11434",
            "qwen3.5:2b",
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

    def test_maps_ollama_connection_refusal_to_unavailable(self):
        failure = urllib.error.URLError(ConnectionRefusedError())
        with patch("urllib.request.urlopen", side_effect=failure):
            with self.assertRaises(ChatbotUnavailable):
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

    def test_generation_uses_configured_ollama_options_and_keep_alive(self):
        body = json.dumps(
            {"message": {"content": "A small next step."}}
        ).encode()
        provider = OllamaProvider(
            "http://127.0.0.1:11434",
            "qwen3.5:2b",
            2,
            num_ctx=2048,
            num_predict=256,
            temperature=0.7,
            keep_alive="5m",
        )
        with patch("urllib.request.urlopen", return_value=BytesIO(body)) as request:
            provider.generate([{"role": "user", "content": "Help me focus."}])

        payload = json.loads(request.call_args.args[0].data)
        self.assertEqual(payload["model"], "qwen3.5:2b")
        self.assertFalse(payload["think"])
        self.assertEqual(payload["keep_alive"], "5m")
        self.assertEqual(payload["options"]["num_ctx"], 2048)
        self.assertEqual(payload["options"]["num_predict"], 256)
        self.assertEqual(payload["options"]["temperature"], 0.7)

    def test_stream_yields_ollama_chunks_and_keeps_model_loaded(self):
        response = BytesIO(
            b'{"message":{"content":"A small "},"done":false}\n'
            b'{"message":{"content":"next step."},"done":true}\n'
        )
        with patch("urllib.request.urlopen", return_value=response) as request:
            self.assertEqual(
                list(self.provider.stream([{"role": "user", "content": "Hi"}])),
                ["A small ", "next step."],
            )

        payload = json.loads(request.call_args.args[0].data)
        self.assertTrue(payload["stream"])
        self.assertEqual(payload["keep_alive"], "5m")
        self.assertEqual(payload["options"]["num_ctx"], 2048)
        self.assertEqual(payload["options"]["num_predict"], 256)

    def test_provider_factory_uses_only_configured_model(self):
        provider = create_chat_provider(
            {
                "OLLAMA_BASE_URL": "http://127.0.0.1:11434",
                "OLLAMA_MODEL": "qwen3.5:2b",
                "CHATBOT_TIMEOUT_SECONDS": 120,
                "OLLAMA_NUM_CTX": 2048,
                "OLLAMA_NUM_PREDICT": 256,
                "OLLAMA_TEMPERATURE": 0.7,
                "OLLAMA_KEEP_ALIVE": "5m",
                "CHATBOT_QUEUE_TIMEOUT_SECONDS": 20,
            }
        )
        self.assertEqual(provider.model, "qwen3.5:2b")


if __name__ == "__main__":
    unittest.main()
