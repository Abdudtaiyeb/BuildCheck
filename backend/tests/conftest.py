import mongomock
import pytest
from buildcheck.main import create_app
from fastapi.testclient import TestClient


@pytest.fixture
def api():
    return TestClient(
        create_app(mongomock.MongoClient().test, "demo"),
        base_url="http://127.0.0.1:8765",
        headers={"X-Session": "demo"},
    )
