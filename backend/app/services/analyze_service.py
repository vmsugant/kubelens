from fastapi import HTTPException

from app.config import get_settings
from app.prompts.manifest import build_user_prompt, parse_llm_json
from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse
from app.schemas.providers import LLMProvider
from app.services.llm.registry import get_provider


def resolve_provider(requested: LLMProvider | None) -> LLMProvider:
    settings = get_settings()
    return requested or settings.default_llm_provider


async def analyze_manifest(request: AnalyzeRequest) -> AnalyzeResponse:
    provider_id = resolve_provider(request.provider)
    provider = get_provider(provider_id)

    if not provider.is_configured():
        raise HTTPException(
            status_code=503,
            detail=(
                f"Provider '{provider_id.value}' is not configured. "
                "Set the API key in backend/.env"
            ),
        )

    user_prompt = build_user_prompt(request)
    raw = await provider.complete(user_prompt)
    return parse_llm_json(raw, provider_id.value)
