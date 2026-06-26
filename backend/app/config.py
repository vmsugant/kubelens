from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

from app.schemas.providers import LLMProvider


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openai_api_key: str = ""
    gemini_api_key: str = ""
    default_llm_provider: LLMProvider = LLMProvider.OPENAI
    host: str = "0.0.0.0"
    port: int = 8000


@lru_cache
def get_settings() -> Settings:
    return Settings()
