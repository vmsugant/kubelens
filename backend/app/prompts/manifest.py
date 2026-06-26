import json

from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse

SYSTEM_PROMPT = (
    "You are a Kubernetes reviewer helping developers reading manifests on GitHub. "
    "Be concise, practical, and accurate. Focus on operability, reliability, and security. "
    "Do not invent cluster-specific facts."
)


def build_messages(user_prompt: str) -> list[dict[str, str]]:
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


def _format_rules(request: AnalyzeRequest) -> str:
    if not request.rules_triggered:
        return "None"
    return "\n".join(
        f"- [{r.id}] {r.message} (path: {r.path})" for r in request.rules_triggered
    )


def build_user_prompt(request: AnalyzeRequest) -> str:
    kind = request.resource.get("kind", "Resource")
    name = (request.resource.get("metadata") or {}).get("name", "unknown")
    return f"""Review this Kubernetes manifest.

Resource: {kind} "{name}"

Triggered static rules:
{_format_rules(request)}

YAML:
```yaml
{request.yaml}
```

Respond with JSON only using this schema:
{{
  "summary": "2-4 sentence plain-English summary",
  "suggestions": ["3-5 actionable improvements"],
  "security_notes": ["0-3 security considerations"]
}}
"""


def parse_llm_json(content: str, provider_used: str) -> AnalyzeResponse:
    text = content.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[-1]
        if text.endswith("```"):
            text = text.rsplit("```", 1)[0]
        text = text.strip()

    data = json.loads(text)
    return AnalyzeResponse(
        summary=str(data.get("summary", "")),
        suggestions=[str(s) for s in data.get("suggestions", [])],
        security_notes=[str(n) for n in data.get("security_notes", [])],
        provider_used=provider_used,
    )
