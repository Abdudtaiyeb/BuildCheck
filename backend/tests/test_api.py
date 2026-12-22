import pytest, mongomock
from fastapi.testclient import TestClient
from buildcheck.main import create_app


@pytest.fixture
def api():
    return TestClient(
        create_app(mongomock.MongoClient().test, "demo"),
        base_url="http://127.0.0.1:8765",
        headers={"X-Session": "demo"},
    )


def test_history(api):
    path = (
        "/api/projects/"
        + api.post("/api/projects", json={"name": "Rover"}).json()["_id"]
    )
    draft = {"expected_head": None, "nodes": [], "connections": []}
    save = path + "/revisions"
    first = api.post(save, json=draft).json()
    assert api.post(save, json=draft).status_code == 409
    second = api.post(
        save,
        json=dict(
            draft, expected_head=first["_id"], nodes=[{"id": "a", "label": "Wheel"}]
        ),
    ).json()
    assert second["number"] == 2
    assert api.get(path).json()["head"] == second["_id"]
    assert api.get("/api/revisions/" + first["_id"]).json() == first


def test_guard(api):
    for key in ("Origin", "Host", "X-Session"):
        assert api.get("/api/projects", headers={key: "invalid"}).status_code in (
            401,
            403,
        )
    assert api.post("/api/projects", json={"name": " "}).status_code == 422
