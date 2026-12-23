import pytest
from buildcheck.portable import Archive, History, digest

EXPECTED = [
    ("rc-car", "min_voltage", 0.92, 3450, 1.2),
    ("rover", "bus_address", 1, 4000, 0.6),
    ("quad", "mass", 0.35, 3000, 0.09),
    ("arm", "current", 0.99, 3850, 0.18),
    ("pump", "battery", 2.4, 5550, 0.12),
    ("conveyor", "protocol", 2.45, 5700, 0.36),
    ("kart", "budget", 2.45, 5550, 1.5),
    ("irrigation", "capability", 0.68, 2450, 0.048),
    ("boat", "max_voltage", 1.05, 4500, 0.8),
    ("solar-wing", "battery", 0.93, 6300, 0.064),
]


def test_preview_is_private_and_read_only(api):
    assert api.get("/api/templates", headers={"X-Session": ""}).status_code == 401
    assert api.get("/api/templates/boat", headers={"X-Session": ""}).status_code == 401
    assert api.get("/api/templates/missing").status_code == 404
    items = api.get("/api/templates").json()
    assert [entry["slug"] for entry in items] == [case[0] for case in EXPECTED]
    for entry in items:
        assert len(entry["parts"]) >= 4 and entry["limits"] and entry["lesson"]
        assert api.get("/api/templates/" + entry["slug"]).status_code == 200
    assert api.get("/api/projects").json() == []


@pytest.mark.parametrize("slug,rule,mass,cost,distance", EXPECTED)
def test_template_copy(api, slug, rule, mass, cost, distance):
    path = "/api/templates/" + slug
    data = api.get(path).json()
    archive = Archive.model_validate(data)
    assert digest(archive.payload) == archive.sha256
    project = api.post("/api/import", json=data).json()
    url = "/api/projects/" + project["_id"]
    latest, old = api.get(url + "/revisions").json()
    assert latest["_id"] == project["head"]
    r2, r1 = ["/api/revisions/" + r["_id"] for r in (latest, old)]
    assert api.get(r2).json()["parent"] == old["_id"]
    first = api.post(r1 + "/validate").json()
    assert [f["rule"] for f in first["findings"] if f["status"] == "FAIL"] == [rule]
    run = api.post(r2 + "/validate").json()
    assert run["counts"]["FAIL"] == run["counts"]["UNKNOWN"] == 0
    assert run["counts"]["TEST_REQUIRED"] and run["counts"]["CONDITIONAL"]
    metrics = run["metrics"]
    assert metrics["mass_kg"] == pytest.approx(mass)
    assert metrics["known_cost_inr"] == cost and metrics["unserved_wh"] == 0
    assert ("ideal_speed_m_s" in metrics) == (slug in ("rc-car", "rover", "kart"))
    trials = api.get(r2 + "/trials").json()
    assert sorted(t["distance_m"] for t in trials) == pytest.approx(
        [distance, 1.1 * distance]
    )
    assert trials[0]["provenance"] == trials[1]["provenance"]
    for t in trials:
        assert t["observed_s"] == 2 and t["gap_s"] == 0
        assert t["mean_speed_m_s"] == pytest.approx(t["distance_m"] / 2)
    exported = History.model_validate_json(api.get(url + "/export").json()["payload"])
    assert len(exported.revisions[1].trials) == 2
    design = api.get(r2).json()["design"]
    design["budget_inr"] = 1
    assert (
        api.post(
            url + "/revisions", json={**design, "expected_head": project["head"]}
        ).status_code
        == 201
    )
    assert api.get(r2).json()["design"]["budget_inr"] > 1
    assert api.get(path).json() == data
    copy = api.post("/api/import", json=data).json()
    assert copy["_id"] != project["_id"] and copy["head"] != project["head"]
