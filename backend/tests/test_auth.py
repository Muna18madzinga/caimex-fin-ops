from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.auth import Organization, User, _password_hash
from backend.database import Base, get_db
from backend.main import app
from backend.models import Usage


def test_login_roles_and_organization_scoped_reads(monkeypatch):
    monkeypatch.setenv("AUTH_SIGNING_SECRET", "test-only-signing-secret-that-is-long-enough")
    monkeypatch.setenv("CAIMEX_BOOTSTRAP_TOKEN", "test-only-bootstrap-token-long-enough")
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine)

    def override_db():
        with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    try:
        client = TestClient(app)
        assert client.get("/api/v1/summary").status_code == 401
        initial = client.post("/api/v1/auth/bootstrap", json={
            "bootstrap_token": "test-only-bootstrap-token-long-enough",
            "organization": "Acme", "email": "admin@acme.example", "password": "a-safe-test-password",
        })
        assert initial.status_code == 201, initial.text
        bearer = {"Authorization": f"Bearer {initial.json()['access_token']}"}
        assert client.get("/api/v1/summary", headers=bearer).status_code == 200
        assert client.post("/api/v1/auth/bootstrap", json={
            "bootstrap_token": "test-only-bootstrap-token-long-enough",
            "organization": "Other", "email": "other@other.example", "password": "a-safe-test-password",
        }).status_code == 409

        with sessions.begin() as db:
            org = Organization(id="other", name="Other")
            user = User(id="auditor", organization_id="other", email="auditor@other.example",
                        password_hash=_password_hash("another-safe-password"), role="auditor", active=True)
            db.add_all([org, user])
            db.add(Usage(id="other-row", organization_id="other", date="2026-11-01", month="2026-11",
                         workloadId="agt-support-triage", department="support", project="demo", provider="openai",
                         model="gpt-6.1-sol", requests=1, inputTokens=1, cachedInputTokens=0, outputTokens=1,
                         reasoningTokens=0, costInput=0, costCached=0, costOutput=0, costReasoning=0, cost=0,
                         tasks=1, errors=0, p50LatencyMs=1, synthetic=False))
        login = client.post("/api/v1/auth/login", json={"email": "auditor@other.example", "password": "another-safe-password"})
        assert login.status_code == 200
        other = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert client.post("/api/v1/usage", json={}, headers=other).status_code == 403
        result = client.get("/api/v1/usage", headers=bearer).json()
        assert all(row["organization_id"] != "other" for row in result["items"])
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
