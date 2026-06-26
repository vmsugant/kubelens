from fastapi import APIRouter, HTTPException

from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse
from app.services.analyze_service import analyze_manifest, resolve_provider
from app.services.cache import cache_get, cache_set

router = APIRouter(tags=["analyze"])


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze(request: AnalyzeRequest) -> AnalyzeResponse:
    provider = resolve_provider(request.provider)

    cached = cache_get(request.yaml, provider)
    if cached:
        return cached.model_copy(
            update={"provider_used": f"{provider.value} (cached)"}
        )

    try:
        response = await analyze_manifest(request)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    cache_set(request.yaml, provider, response)
    return response
