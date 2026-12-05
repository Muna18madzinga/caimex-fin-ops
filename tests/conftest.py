import os
import tempfile
from pathlib import Path

import pytest

# Point the app at an isolated database before any app module is imported.
_TEST_DB = Path(tempfile.mkdtemp(prefix="caimex-tests-")) / "test.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB}"
os.environ["CAIMEX_API_KEY"] = ""


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    # Entering the context runs the lifespan hook, which creates the schema.
    with TestClient(app) as test_client:
        yield test_client
