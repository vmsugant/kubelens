from openai import AsyncOpenAI

from app.config import get_settings
from app.prompts.manifest import build_messages
from app.schemas.providers import LLMProvider
from app.services.llm.base import BaseLLMProvider


class OpenAIProvider(BaseLLMProvider):
    name = LLMProvider.OPENAI
    api_key_setting = "openai_api_key"

    async def _complete_impl(self, user_prompt: str) -> str:
        settings = get_settings()
        client = AsyncOpenAI(api_key=settings.openai_api_key)
        messages = build_messages(user_prompt)

        response = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=messages,
            response_format={"type": "json_object"},
            temperature=0.2,
        )

        return response.choices[0].message.content or ""
