from abc import ABC, abstractmethod
from typing import ClassVar

from app.config import get_settings
from app.schemas.providers import LLMProvider


class BaseLLMProvider(ABC):
    name: ClassVar[LLMProvider]
    api_key_setting: ClassVar[str]

    def is_configured(self) -> bool:
        return bool(getattr(get_settings(), self.api_key_setting))

    async def complete(self, user_prompt: str) -> str:
        content = await self._complete_impl(user_prompt)
        if not content:
            raise RuntimeError(f"{self.name.value} returned empty content")
        return content

    @abstractmethod
    async def _complete_impl(self, user_prompt: str) -> str:
        """Provider-specific LLM call. Return raw JSON string from the model."""
        raise NotImplementedError
