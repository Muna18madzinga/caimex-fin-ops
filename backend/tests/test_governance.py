"""Exercise the persisted sandbox state machine through its public API."""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from backend.database import Base, get_db
from backend.main import app
from backend.models import Usage
from backend.seed import load_fixture


def test_proposal_requires_auth_and_approval(tmp_path, monkeypatch):
    monkeypatch.setenv("CAIMEX_DEMO_TOKEN", "test-secret")
    engine = create_engine(f"sqlite:///{tmp_path / 'governance.db'}")
    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine)
    matching = [row for row in load_fixture()["usage"] if row["workloadId"] == "agt-support-triage" and row["date"] >= "2026-11-01"]
    with sessions.begin() as session:
        session.add_all(Usage(**row, synthetic=True) for row in matching)

    def temporary_db():
        with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = temporary_db
    try:
        client = TestClient(app)
        path = "/api/v1/governance/proposals/OPT-0012"
        assert client.post(f"{path}/approve", json={}).status_code == 401
        headers = {"x-caimex-token": "test-secret"}
        assert client.post(f"{path}/execute", json={}, headers=headers).status_code == 409
        approved = client.post(f"{path}/approve", json={"comment": "Review complete"}, headers=headers)
        assert approved.status_code == 200
        assert approved.json()["opp"]["OPT-0012"]["status"] == "approved"
        assert client.post(f"{path}/approve", json={}, headers=headers).status_code == 409
        assert client.post(f"{path}/execute", json={}, headers=headers).status_code == 200
        verified = client.post(f"{path}/verify", json={}, headers=headers)
        assert verified.status_code == 200
        assert verified.json()["opp"]["OPT-0012"]["status"] == "verified"
        assert len(client.get("/api/v1/governance/state", headers=headers).json()["events"]) == 3
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
