"""Exercise the persisted sandbox state machine through its public API."""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from backend.auth import Organization, User, _password_hash
from backend.database import Base, get_db
from backend.main import app
from backend.models import Usage
from backend.seed import load_fixture


def test_proposal_requires_auth_and_approval(tmp_path, monkeypatch):
    monkeypatch.setenv("AUTH_SIGNING_SECRET", "test-only-signing-secret-that-is-long-enough")
    monkeypatch.setenv("CAIMEX_BOOTSTRAP_TOKEN", "test-only-bootstrap-token-long-enough")
    engine = create_engine(f"sqlite:///{tmp_path / 'governance.db'}")

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine)
    matching = [
        row
        for row in load_fixture()["usage"]
        if row["workloadId"] == "agt-support-triage" and row["date"] >= "2026-11-01"
    ]
    with sessions.begin() as session:
        session.add(Organization(id="demo", name="Nexus Demo"))
        session.add_all(Usage(**row, synthetic=True, organization_id="demo") for row in matching)

    def temporary_db():
        with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = temporary_db
    try:
        client = TestClient(app)
        admin_login = client.post(
            "/api/v1/auth/bootstrap",
            json={
                "bootstrap_token": "test-only-bootstrap-token-long-enough",
                "organization": "Nexus Demo",
                "email": "admin@nexus.example",
                "password": "long-admin-password",
            },
        )
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        with sessions.begin() as session:
            session.add(
                User(
                    id="executor",
                    organization_id="demo",
                    email="executor@nexus.example",
                    password_hash=_password_hash("long-executor-password"),
                    role="finops_manager",
                    active=True,
                )
            )
        executor_login = client.post(
            "/api/v1/auth/login", json={"email": "executor@nexus.example", "password": "long-executor-password"}
        )
        executor_headers = {"Authorization": f"Bearer {executor_login.json()['access_token']}"}
        path = "/api/v1/governance/proposals/OPT-0012"
        assert client.post(f"{path}/approve", json={}).status_code == 401
        assert client.post(f"{path}/execute", json={}, headers=admin_headers).status_code == 409
        approved = client.post(f"{path}/approve", json={"comment": "Review complete"}, headers=admin_headers)
        assert approved.status_code == 200
        assert approved.json()["opp"]["OPT-0012"]["status"] == "approved"
        assert client.post(f"{path}/approve", json={}, headers=admin_headers).status_code == 409
        assert client.post(f"{path}/execute", json={}, headers=admin_headers).status_code == 403
        assert client.post(f"{path}/execute", json={}, headers=executor_headers).status_code == 200
        verified = client.post(f"{path}/verify", json={}, headers=executor_headers)
        assert verified.status_code == 200
        assert verified.json()["opp"]["OPT-0012"]["status"] == "verified"
        assert len(client.get("/api/v1/governance/state", headers=admin_headers).json()["events"]) == 3
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
