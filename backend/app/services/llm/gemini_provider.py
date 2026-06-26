import google.generativeai as genai

from app.config import get_settings
from app.prompts.manifest import SYSTEM_PROMPT
from app.schemas.providers import LLMProvider
from app.services.llm.base import BaseLLMProvider


class GeminiProvider(BaseLLMProvider):
    name = LLMProvider.GEMINI
    api_key_setting = "gemini_api_key"

    async def _complete_impl(self, user_prompt: str) -> str:
        settings = get_settings()
        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel(
            model_name="gemini-2.0-flash",
            system_instruction=SYSTEM_PROMPT,
        )

        response = await model.generate_content_async(
            user_prompt,
            generation_config={
                "temperature": 0.2,
                "response_mime_type": "application/json",
            },
        )

        return response.text or ""
