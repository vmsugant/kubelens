from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True}


def test_analyze_without_api_key_returns_503():
    response = client.post(
        "/analyze",
        json={
            "yaml": "apiVersion: v1\nkind: Pod\nmetadata:\n  name: test",
            "resource": {
                "apiVersion": "v1",
                "kind": "Pod",
                "metadata": {"name": "test"},
                "spec": {},
            },
            "rules_triggered": [],
        },
    )
    assert response.status_code == 503


def test_parse_llm_json():
    from app.prompts.manifest import parse_llm_json
    from app.schemas.providers import LLMProvider

    result = parse_llm_json(
        '{"summary":"ok","suggestions":["a"],"security_notes":[]}',
        LLMProvider.OPENAI.value,
    )
    assert result.summary == "ok"
    assert result.suggestions == ["a"]
    assert result.provider_used == LLMProvider.OPENAI.value


def test_registry_covers_all_providers():
    from app.schemas.providers import LLMProvider
    from app.services.llm.registry import PROVIDER_REGISTRY

    assert set(PROVIDER_REGISTRY.keys()) == set(LLMProvider)
