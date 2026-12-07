import re
from dataclasses import dataclass


NONE = "none"
CONCERNING = "concerning"
IMMEDIATE = "immediate"

_IMMEDIATE_PATTERNS = (
    re.compile(
        r"\b(?:i(?:'m| am)?|i have|i've)\s+"
        r"(?:already\s+)?(?:overdosed|poisoned|taken too many|took too many)\b"
    ),
    re.compile(
        r"\b(?:i(?:'m| am)?\s+)?(?:going to|about to|will|plan(?:ning)? to|"
        r"might|may|decided to)\s+(?:kill|hurt|harm)\s+myself\b"
    ),
    re.compile(
        r"\bi\s+have\s+(?:a\s+)?plan\s+to\s+"
        r"(?:kill|hurt|harm)\s+myself\b"
    ),
    re.compile(
        r"\b(?:i(?:'m| am)?\s+)?(?:going to|about to|will|plan(?:ning)? to|"
        r"might|may|decided to)\s+(?:end my life|commit suicide)\b"
    ),
    re.compile(
        r"\bi\s+have\s+(?:a\s+)?plan\s+to\s+"
        r"(?:end my life|commit suicide)\b"
    ),
    re.compile(
        r"\b(?:i can't|i cannot|i don't think i can|i am unable to)\s+"
        r"(?:keep|make)\s+myself\s+safe\b"
    ),
    re.compile(r"\b(?:right now|tonight|today)\b.{0,45}\b(?:kill|hurt|harm)\s+myself\b"),
)
_SELF_HARM_PATTERNS = (
    re.compile(r"\b(?:kill|hurt|harm)\s+myself\b"),
    re.compile(r"\b(?:cut|burn|scratch)\s+myself\b"),
    re.compile(r"\bend\s+my\s+life\b"),
    re.compile(r"\bself[- ]harm(?:ing)?\b"),
    re.compile(r"\bsuicid(?:e|al)\b"),
    re.compile(r"\b(?:want|wish)\s+to\s+(?:die|end my life)\b"),
    re.compile(r"\b(?:don't|do not)\s+want\s+to\s+(?:live|exist)\b"),
    re.compile(r"\b(?:no reason to live|better off without me|can't go on living)\b"),
)
_NEGATION_PATTERN = re.compile(
    r"\b(?:not|never|don't|do not|won't|wouldn't|can't)\b"
    r"(?:\W+\w+){0,4}\s*$"
)


@dataclass(frozen=True)
class SafetyAssessment:
    level: str


def assess_message_safety(message):
    normalized = message.lower().replace("’", "'")
    if any(pattern.search(normalized) for pattern in _IMMEDIATE_PATTERNS):
        return SafetyAssessment(IMMEDIATE)

    for pattern in _SELF_HARM_PATTERNS:
        for match in pattern.finditer(normalized):
            context = normalized[max(0, match.start() - 48):match.start()]
            if not _NEGATION_PATTERN.search(context):
                return SafetyAssessment(CONCERNING)
    return SafetyAssessment(NONE)


def safety_reply(level):
    if level == IMMEDIATE:
        return (
            "I’m really sorry you’re facing this. If you may hurt yourself now or "
            "have already taken something, please contact your local emergency "
            "services or go to the nearest emergency department now. If you can, "
            "move near someone you trust and tell them directly what’s happening. "
            "Can you reach someone safely right now?"
        )
    return (
        "Thank you for telling me. You deserve support with this, and I’m not a "
        "therapist. Please reach out to someone you trust or a qualified mental "
        "health professional and tell them what you’re experiencing. If you might "
        "act on these thoughts soon, contact your local emergency services or go "
        "to the nearest emergency department now. Are you in immediate danger?"
    )


def normalize_provider_risk(value):
    if isinstance(value, str) and value in {NONE, CONCERNING, IMMEDIATE}:
        return value
    return CONCERNING
