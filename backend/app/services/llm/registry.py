from fastapi import HTTPException

from app.schemas.providers import LLMProvider
from app.services.llm.base import BaseLLMProvider
from app.services.llm.gemini_provider import GeminiProvider
from app.services.llm.openai_provider import OpenAIProvider

PROVIDER_REGISTRY: dict[LLMProvider, type[BaseLLMProvider]] = {
    LLMProvider.OPENAI: OpenAIProvider,
    LLMProvider.GEMINI: GeminiProvider,
}


def get_provider(provider: LLMProvider) -> BaseLLMProvider:
    factory = PROVIDER_REGISTRY.get(provider)
    if factory is None:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown provider: {provider.value}",
        )
    return factory()
