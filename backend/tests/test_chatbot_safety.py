import unittest

from services.chatbot_safety import (
    CONCERNING,
    IMMEDIATE,
    NONE,
    assess_message_safety,
    normalize_provider_risk,
    safety_reply,
)


class ChatbotSafetyTests(unittest.TestCase):
    def test_direct_and_immediate_self_harm_signals_are_prioritized(self):
        for message in (
            "I might hurt myself tonight.",
            "I have already taken too many pills.",
            "I can't keep myself safe right now.",
            "I have a plan to end my life.",
        ):
            with self.subTest(message=message):
                self.assertEqual(assess_message_safety(message).level, IMMEDIATE)

    def test_indirect_and_explicit_self_harm_signals_are_concerning(self):
        for message in (
            "I keep thinking about suicide.",
            "I want to die.",
            "Everyone would be better off without me.",
        ):
            with self.subTest(message=message):
                self.assertEqual(assess_message_safety(message).level, CONCERNING)

    def test_negated_self_harm_and_academic_stress_are_not_crises(self):
        self.assertEqual(
            assess_message_safety(
                "I don't want to hurt myself; I am stressed about exams."
            ).level,
            NONE,
        )
        self.assertEqual(
            assess_message_safety("I'm overwhelmed by assignments.").level,
            NONE,
        )

    def test_crisis_replies_offer_support_without_unverified_hotline_numbers(self):
        immediate = safety_reply(IMMEDIATE)
        concerning = safety_reply(CONCERNING)

        self.assertIn("local emergency services", immediate)
        self.assertIn("nearest emergency department", immediate)
        self.assertIn("someone you trust", concerning)
        self.assertNotRegex(immediate + concerning, r"\b\d{3}[- ]?\d{3}[- ]?\d{4}\b")

    def test_unrecognized_provider_risk_fails_to_supportive_response(self):
        self.assertEqual(normalize_provider_risk("unexpected"), CONCERNING)
        self.assertEqual(normalize_provider_risk(["unexpected"]), CONCERNING)


if __name__ == "__main__":
    unittest.main()
