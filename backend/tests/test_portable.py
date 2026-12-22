import json

from buildcheck.portable import digest


def source(api):
    key = api.post("/api/projects", json={"name": "Test"}).json()["_id"]
    path = "/api/projects/" + key
    head = None
    for label in ["first", "second"]:
        head = api.post(
            path + "/revisions",
            json={
                "expected_head": head,
                "nodes": [{"id": "a", "label": label}],
                "connections": [],
            },
        ).json()["_id"]
    api.post(
        "/api/revisions/" + head + "/csv",
        json="t_s,x_m,y_m\\n0,0,0\\n1,3,4".replace("\\n", "\n"),
    )
    return path, api.get(path + "/export").json()


def test_copy(api):
    path, archive = source(api)
    copy = api.post("/api/import", json=archive).json()
    new = "/api/projects/" + copy["_id"]
    assert new != path and len(api.get(new + "/revisions").json()) == 2
    assert (
        api.get("/api/revisions/" + copy["head"] + "/trials").json()[0]["distance_m"]
        == 5
    )
    assert api.get(path + "/export").json() == archive


def test_corrupt(api):
    _path, archive = source(api)
    archive["payload"] += " "
    assert api.post("/api/import", json=archive).status_code == 422
    data = json.loads(archive["payload"])
    data["revisions"][1]["design"]["nodes"][0]["mass_kg"] = -5
    archive["payload"] = json.dumps(data)
    archive["sha256"] = digest(archive["payload"])
    assert api.post("/api/import", json=archive).status_code == 422
    assert len(api.get("/api/projects").json()) == 1
