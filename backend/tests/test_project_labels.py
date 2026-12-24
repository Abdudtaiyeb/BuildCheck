import json
from typing import get_args

import mongomock
from buildcheck.main import create_app
from buildcheck.models import ProjectType
from buildcheck.portable import LEGACY_FIELDS, digest
from buildcheck.repo import record
from buildcheck.templates import EXAMPLES
from fastapi.testclient import TestClient


def test_project_choices_and_both_template_generations(api):
    options = api.get("/api/project-options").json()
    types = {t["id"]: t for t in options["types"]}
    assert set(types) == set(get_args(ProjectType))
    assert len(options["disciplines"]) == 12
    for example in EXAMPLES:
        info = types[example.slug]
        assert info["discipline"] in example.fields.split(" · ")
        assert info["profile"] == (
            "rover" if example.slug in {"rc-car", "rover", "kart"} else "generic"
        )
        old = example.history.model_dump_json(exclude=LEGACY_FIELDS)
        for data in (
            {"payload": old, "sha256": digest(old)},
            api.get("/api/templates/" + example.slug).json(),
        ):
            project = api.post("/api/import", json=data).json()
            assert project["discipline"] == info["discipline"]
            assert project["project_type"] == example.slug
            assert project["domain"] == info["profile"]


def test_old_project_remains_general_and_filters_combine():
    db = mongomock.MongoClient().test
    old = record(name="RC Car", domain="rover", head=None)
    db.projects.insert_one(old.copy())
    client = TestClient(
        create_app(db, "demo"),
        base_url="http://127.0.0.1:8765",
        headers={"X-Session": "demo"},
    )
    for kind in ["arm", "rover"]:
        client.post(
            "/api/projects",
            json={"name": kind, "discipline": "Robotics", "project_type": kind},
        )

    def rows(**params):
        return client.get("/api/dashboard", params=params).json()["items"]

    assert [r["name"] for r in rows(discipline="General", project_type="general")] == [
        "RC Car"
    ]
    assert [
        r["name"]
        for r in rows(discipline="Robotics", project_type="arm", domain="generic")
    ] == ["arm"]
    assert not rows(discipline="Marine", project_type="rover")
    assert len(rows(discipline="Robotics", limit=1, offset=1)) == 1
    assert db.projects.find_one({"_id": old["_id"]}) == old


def test_profile_independent_and_labels_roundtrip(api):
    for invalid in (
        {"discipline": "invalid"},
        {"project_type": "xyz"},
        {"domain": "boat"},
    ):
        assert (
            api.post("/api/projects", json={"name": "test", **invalid}).status_code
            == 422
        )
        assert api.get("/api/dashboard", params=invalid).status_code == 422
    labels = {
        "discipline": "Electronics",
        "project_type": "rc-car",
        "domain": "generic",
    }
    project = api.post("/api/projects", json={"name": "Circuit", **labels}).json()
    url = "/api/projects/" + project["_id"]
    revision = api.post(
        url + "/revisions", json={"nodes": [], "connections": [], "expected_head": None}
    ).json()
    result = api.post("/api/revisions/" + revision["_id"] + "/validate").json()
    assert "ideal_speed_m_s" not in result["metrics"]
    original = api.get(url + "/export").json()
    copied = api.post("/api/import", json=original).json()
    assert all(copied[k] == v for k, v in labels.items())
    legacy = api.get(url + "/export?legacy=true").json()
    assert json.loads(legacy["payload"])["project"] == {
        "name": "Circuit",
        "domain": "generic",
    }
    assert api.post("/api/import", json=legacy).json()["project_type"] == "general"
    assert api.get(url + "/export").json() == original
