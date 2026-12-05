import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base, get_db
from backend.main import app
from backend.models import Investigation
from backend.pricing import replay
from backend.seed import load_fixture


@pytest.fixture()
def client(monkeypatch):
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(engine)

    def override_db():
        with session_factory() as session:
            yield session

    monkeypatch.setenv("AUTH_SIGNING_SECRET", "test-signing-secret-value-with-at-least-32-characters")
    monkeypatch.setenv("CAIMEX_BOOTSTRAP_TOKEN", "test-one-time-bootstrap-token-with-more-than-32-characters")
    monkeypatch.setenv("CAIMEX_AUTO_INIT", "0")
    monkeypatch.setenv("CAIMEX_SEED_DEMO", "0")
    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as client:
            yield client, session_factory
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()


def test_end_to_end_usage_and_investigation_persist(client):
    api, sessions = client
    telemetry = {
        "id": "traffic-1",
        "date": "2026-11-27",
        "workloadId": load_fixture()["workloads"][0]["id"],
        "model": "gpt-6.1-sol",
        "requests": 1,
        "tasks": 1,
        "totalInputTokens": 1_000_000,
        "cachedInputTokens": 250_000,
        "totalOutputTokens": 150_000,
        "reasoningTokens": 50_000,
    }
    setup = api.post(
        "/api/v1/auth/bootstrap",
        json={
            "bootstrap_token": "test-one-time-bootstrap-token-with-more-than-32-characters",
            "organization": "Test Company",
            "email": "admin@example.com",
            "password": "a-long-test-password",
        },
    )
    assert setup.status_code == 201, setup.text
    token = {"Authorization": f"Bearer {setup.json()['access_token']}"}
    assert api.post("/api/v1/usage", json=telemetry).status_code == 401
    first = api.post("/api/v1/usage", json=telemetry, headers=token)
    assert first.status_code == 201, first.text
    assert first.json()["created"]
    retry = api.post("/api/v1/usage", json=telemetry, headers=token)
    assert retry.status_code == 201, retry.text
    assert retry.json()["created"] is False
    conflict = api.post("/api/v1/usage", json={**telemetry, "requests": 2}, headers=token)
    assert conflict.status_code == 409

    item = api.get("/api/v1/usage", headers=token).json()["items"][0]
    assert item["inputTokens"] == 750_000
    assert item["outputTokens"] == 100_000
    assert item["cost"] == 3.025
    assert api.get("/api/v1/summary", headers=token).json()["totals"]["cost"] == 3.025
    scenario = api.get("/api/v1/forecast?horizon=1", headers=token).json()
    assert scenario["forecasts"][0]["forecast"] == pytest.approx(3.025 * 31)

    launched = api.post(
        "/api/v1/investigations", headers=token, json={"month": "2026-11", "prompt": "What generated the spend?"}
    )
    assert launched.status_code == 201, launched.text
    investigation = launched.json()
    assert investigation["report"]["evidence"] == ["traffic-1"]
    assert api.get("/api/v1/investigations", headers=token).json()["items"][0] == investigation
    with sessions() as session:
        assert session.get(Investigation, investigation["id"]).report["total"] == 3.025


def test_replay_requires_actual_usage(client):
    _, sessions = client
    with sessions() as session:
        assert replay(session, load_fixture()["proposals"][0]) is None
