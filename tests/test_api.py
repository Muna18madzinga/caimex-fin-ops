from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_and_readiness():
    assert client.get("/health").json()["status"] == "ok"
    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["database"] == "connected"


def test_dashboard_shape():
    response = client.get("/api/v1/dashboard")
    assert response.status_code == 200
    payload = response.json()
    assert {"summary", "forecast", "spend_by_model", "spend_by_agent"} <= payload.keys()


def test_usage_ingestion_rejects_cached_tokens_above_input():
    payload = {
        "department": "Finance", "agent_name": "Invoice Agent", "provider": "OpenAI",
        "model": "unknown-model", "input_tokens": 10, "cached_input_tokens": 11,
        "output_tokens": 2,
    }
    assert client.post("/api/v1/usage", json=payload).status_code == 422


def test_usage_endpoint_has_pagination_contract():
    response = client.get("/api/v1/usage?limit=10&offset=0")
    assert response.status_code == 200
    assert {"items", "total", "limit", "offset"} <= response.json().keys()


def test_request_id_is_returned():
    response = client.get("/health", headers={"X-Request-ID": "submission-check-01"})
    assert response.headers["X-Request-ID"] == "submission-check-01"


def test_api_key_is_enforced_when_configured(monkeypatch):
    from app.core import security

    monkeypatch.setattr(security.settings, "caimex_api_key", "test-secret-key")
    assert client.get("/api/v1/dashboard").status_code == 401
    authorised = client.get("/api/v1/dashboard", headers={"X-API-Key": "test-secret-key"})
    assert authorised.status_code == 200
