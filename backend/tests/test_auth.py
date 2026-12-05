from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base, get_db
from backend.main import app
from backend.models import Usage


def test_login_roles_and_organization_scoped_reads(monkeypatch):
    monkeypatch.setenv("AUTH_SIGNING_SECRET", "test-only-signing-secret-that-is-long-enough")
    monkeypatch.setenv("CAIMEX_BOOTSTRAP_TOKEN", "test-only-bootstrap-token-long-enough")
    monkeypatch.setenv("CAIMEX_ORG_PROVISIONING_TOKEN", "test-only-org-provisioning-token-long-enough")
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
        initial = client.post(
            "/api/v1/auth/bootstrap",
            json={
                "bootstrap_token": "test-only-bootstrap-token-long-enough",
                "organization": "Acme",
                "email": "admin@acme.example",
                "password": "a-safe-test-password",
            },
        )
        assert initial.status_code == 201, initial.text
        bearer = {"Authorization": f"Bearer {initial.json()['access_token']}"}
        assert client.get("/api/v1/summary", headers=bearer).status_code == 200
        assert (
            client.post(
                "/api/v1/auth/bootstrap",
                json={
                    "bootstrap_token": "test-only-bootstrap-token-long-enough",
                    "organization": "Other",
                    "email": "other@other.example",
                    "password": "a-safe-test-password",
                },
            ).status_code
            == 409
        )

        provisioned = client.post(
            "/api/v1/auth/organizations",
            json={
                "organization": "Other",
                "email": "admin@other.example",
                "password": "another-safe-password",
            },
        )
        assert provisioned.status_code == 401
        provisioned = client.post(
            "/api/v1/auth/organizations",
            headers={
                "x-caimex-org-provisioning-token": "test-only-org-provisioning-token-long-enough",
            },
            json={
                "organization": "Other",
                "email": "admin@other.example",
                "password": "another-safe-password",
            },
        )
        assert provisioned.status_code == 201
        other_org_id = provisioned.json()["organization_id"]
        other_admin = {"Authorization": f"Bearer {provisioned.json()['access_token']}"}
        created_auditor = client.post(
            "/api/v1/auth/users",
            headers=other_admin,
            json={
                "email": "auditor@other.example",
                "password": "another-safe-password",
                "role": "auditor",
            },
        )
        assert created_auditor.status_code == 201
        assert created_auditor.json()["active"] is True
        managed_users = client.get("/api/v1/auth/users", headers=other_admin)
        assert managed_users.status_code == 200
        assert {item["email"] for item in managed_users.json()["items"]} == {
            "admin@other.example",
            "auditor@other.example",
        }
        auditor_login = client.post(
            "/api/v1/auth/login",
            json={
                "email": "auditor@other.example",
                "password": "another-safe-password",
            },
        )
        other = {"Authorization": f"Bearer {auditor_login.json()['access_token']}"}
        assert client.get("/api/v1/auth/users", headers=other).status_code == 403
        with sessions.begin() as db:
            db.add(
                Usage(
                    id="other-row",
                    organization_id=other_org_id,
                    date="2026-11-01",
                    month="2026-11",
                    workloadId="agt-support-triage",
                    department="support",
                    project="demo",
                    provider="openai",
                    model="gpt-6.1-sol",
                    requests=1,
                    inputTokens=1,
                    cachedInputTokens=0,
                    outputTokens=1,
                    reasoningTokens=0,
                    costInput=0,
                    costCached=0,
                    costOutput=0,
                    costReasoning=0,
                    cost=0,
                    tasks=1,
                    errors=0,
                    p50LatencyMs=1,
                    synthetic=False,
                )
            )
        telemetry = {
            "id": "unauthorized-row",
            "date": "2026-11-02",
            "workloadId": "agt-support-triage",
            "model": "gpt-6.1-sol",
            "requests": 1,
            "totalInputTokens": 1,
            "totalOutputTokens": 1,
        }
        assert client.post("/api/v1/usage", json=telemetry, headers=other).status_code == 403
        result = client.get("/api/v1/usage", headers=bearer).json()
        assert all(row["organization_id"] != "other" for row in result["items"])
        assert all(row["id"] != "other-row" for row in result["items"])
        decision = client.post(
            "/api/v1/governance/proposals/OPT-0012/approve", headers=bearer, json={"comment": "Tenant one"}
        )
        assert decision.status_code == 200
        assert decision.json()["opp"]["OPT-0012"]["status"] == "approved"
        assert client.get("/api/v1/governance/state", headers=other).json()["opp"] == {}
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_login_lockout_expires_after_fifteen_minutes(monkeypatch):
    from backend import auth

    monkeypatch.setenv("AUTH_SIGNING_SECRET", "test-only-signing-secret-that-is-long-enough")
    monkeypatch.setenv("CAIMEX_ORG_PROVISIONING_TOKEN", "test-only-org-provisioning-token-long-enough")
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine)

    def override_db():
        with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    now = [1000.0]
    monkeypatch.setattr(auth.time, "time", lambda: now[0])
    try:
        client = TestClient(app)
        created = client.post(
            "/api/v1/auth/organizations",
            headers={
                "x-caimex-org-provisioning-token": "test-only-org-provisioning-token-long-enough",
            },
            json={"organization": "Lockout", "email": "lockout@example.org", "password": "correct-password-value"},
        )
        assert created.status_code == 201
        for _ in range(5):
            assert (
                client.post(
                    "/api/v1/auth/login", json={"email": "lockout@example.org", "password": "wrong-password"}
                ).status_code
                == 401
            )
        blocked = client.post(
            "/api/v1/auth/login", json={"email": "lockout@example.org", "password": "correct-password-value"}
        )
        assert blocked.status_code == 429
        now[0] += 15 * 60
        allowed = client.post(
            "/api/v1/auth/login", json={"email": "lockout@example.org", "password": "correct-password-value"}
        )
        assert allowed.status_code == 200
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_login_failure_counter_is_atomic_across_sessions(tmp_path):
    from concurrent.futures import ThreadPoolExecutor

    from backend.auth import LoginThrottle, _record_login_failure

    engine = create_engine(f"sqlite:///{tmp_path / 'shared-throttle.db'}", connect_args={"timeout": 30})
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine)
    key = "a" * 64

    def record_failure(_):
        with sessions() as session:
            _record_login_failure(session, key, 2000)

    try:
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(record_failure, range(24)))
        with sessions() as session:
            row = session.get(LoginThrottle, key)
            assert row is not None
            assert row.failures == 24
            assert row.window_started == 2000
    finally:
        engine.dispose()


def test_bootstrap_claim_allows_only_one_concurrent_initial_admin(monkeypatch, tmp_path):
    from concurrent.futures import ThreadPoolExecutor

    from fastapi import HTTPException

    from backend.auth import BootstrapInput, bootstrap

    monkeypatch.setenv("AUTH_SIGNING_SECRET", "test-only-signing-secret-that-is-long-enough")
    monkeypatch.setenv("CAIMEX_BOOTSTRAP_TOKEN", "test-only-bootstrap-token-long-enough")
    engine = create_engine(f"sqlite:///{tmp_path / 'bootstrap-race.db'}", connect_args={"timeout": 30})
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine)

    def attempt(index):
        body = BootstrapInput(
            bootstrap_token="test-only-bootstrap-token-long-enough",
            organization="Concurrent Setup",
            email=f"admin{index}@example.org",
            password="concurrent-bootstrap-password",
        )
        with sessions() as db:
            try:
                return bootstrap(body, db)
            except HTTPException as exc:
                return exc.status_code

    try:
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(attempt, range(8)))
        assert sum(isinstance(result, dict) for result in results) == 1
        assert results.count(409) == 7
    finally:
        engine.dispose()
