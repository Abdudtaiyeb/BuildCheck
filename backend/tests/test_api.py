import pytest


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


def test_saved_analysis(api):
    key = api.post("/api/projects", json={"name": "Cart", "domain": "rover"}).json()[
        "_id"
    ]
    nodes = [
        {
            "id": "a",
            "label": "Source",
            "mass_kg": 1,
            "ports": [{"id": "p", "kind": "power", "direction": "out", "voltage_v": 9}],
        },
        {
            "id": "b",
            "label": "Sensor",
            "mass_kg": 1,
            "ports": [{"id": "p", "kind": "power", "direction": "in", "max_v": 5}],
        },
    ]
    data = {
        "expected_head": None,
        "nodes": nodes,
        "connections": [
            {"source": {"node": "a", "port": "p"}, "target": {"node": "b", "port": "p"}}
        ],
        "rolling_coefficient": 0.1,
    }
    rev = api.post(f"/api/projects/{key}/revisions", json=data).json()["_id"]
    path = "/api/revisions/" + rev
    assert api.get(path + "/latest-check").json() is None
    run = api.post(path + "/validate").json()
    assert run["metrics"]["rolling_force_n"] == pytest.approx(1.96133)
    assert run["findings"][0]["status"] == "FAIL"
    assert api.get("/api/runs/" + run["_id"]).json() == run
    assert (
        api.post(path + "/csv", json="t_s,x_m,y_m\n0,1,2\n1,4,6").json()["distance_m"]
        == 5
    )
    assert api.get(path + "/latest-check").json() == run


def test_trial_history(api):
    key = api.post("/api/projects", json={"name": "Trial"}).json()["_id"]
    rev = api.post(
        f"/api/projects/{key}/revisions",
        json={"expected_head": None, "nodes": [], "connections": []},
    ).json()["_id"]
    path = f"/api/revisions/{rev}"
    run = api.post(path + "/csv", json="t_s,x_m,y_m\n0,0,0\n1,3,4\n4,100,200").json()
    assert run["mean_speed_m_s"] == 5 and run["gap_s"] == 3
    assert api.get("/api/runs/" + run["_id"]).json()["trace"][-1] == [4, 100, 200]
    history = api.get(path + "/trials").json()
    assert len(history) == 1 and "trace" not in history[0]

    report = api.get(f"/api/projects/{key}/reports/" + run["_id"]).json()
    assert report["run"] == run and report["revision"]["_id"] == rev
    other = api.post("/api/projects", json={"name": "Other"}).json()["_id"]
    assert api.get(f"/api/projects/{other}/reports/" + run["_id"]).status_code == 404


def test_catalog(api):
    data = {"key": "Supply", "part": {"id": "item", "label": "Supply", "mass_kg": 1}}
    first = api.post("/api/components", json=data).json()
    data["part"]["mass_kg"] = 2
    second = api.post("/api/components", json=data).json()
    assert second["version"] == 2
    assert api.get("/api/components/" + first["_id"]).json() == first
    assert [
        c["part"]["mass_kg"] for c in api.get("/api/components?key=Supply").json()
    ] == [2, 1]
    bad = {"id": "out", "direction": "out", "kind": "signal"}
    data["part"]["ports"] = [bad, bad]
    assert api.post("/api/components", json=data).status_code == 422
