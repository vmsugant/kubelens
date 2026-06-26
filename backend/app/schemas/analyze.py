from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.providers import LLMProvider


class RuleHit(BaseModel):
    id: str
    severity: Literal["warn", "error"] = "warn"
    path: str
    message: str
    line_hint: int | None = Field(default=None, alias="lineHint")

    model_config = {"populate_by_name": True}


class AnalyzeRequest(BaseModel):
    yaml: str
    resource: dict[str, Any]
    rules_triggered: list[RuleHit] = Field(default_factory=list)
    provider: LLMProvider | None = None


class AnalyzeResponse(BaseModel):
    summary: str
    suggestions: list[str]
    security_notes: list[str] = Field(default_factory=list)
    provider_used: str
