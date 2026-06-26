from enum import StrEnum


class LLMProvider(StrEnum):
    """Canonical LLM provider identifiers (API + internal code)."""

    OPENAI = "openai"
    GEMINI = "gemini"
