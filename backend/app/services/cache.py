import hashlib
import time

from app.schemas.analyze import AnalyzeResponse
from app.schemas.providers import LLMProvider

_CACHE: dict[str, tuple[float, AnalyzeResponse]] = {}
_TTL_SECONDS = 3600


def cache_get(yaml_text: str, provider: LLMProvider) -> AnalyzeResponse | None:
    key = _cache_key(yaml_text, provider)
    entry = _CACHE.get(key)
    if not entry:
        return None
    expires_at, response = entry
    if time.time() > expires_at:
        _CACHE.pop(key, None)
        return None
    return response


def cache_set(
    yaml_text: str, provider: LLMProvider, response: AnalyzeResponse
) -> None:
    key = _cache_key(yaml_text, provider)
    _CACHE[key] = (time.time() + _TTL_SECONDS, response)


def _cache_key(yaml_text: str, provider: LLMProvider) -> str:
    digest = hashlib.sha256(yaml_text.encode()).hexdigest()
    return f"{provider.value}:{digest}"
