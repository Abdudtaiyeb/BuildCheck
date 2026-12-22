import json

import pytest
from buildcheck.engine import evaluate
from buildcheck.models import Design, Port
from buildcheck.portable import digest
from pydantic import ValidationError


def findings(output, inputs):
    nodes = []
    edges = []
    for i, p in enumerate([output, *inputs]):
        nodes.append(
            {
                "id": str(i),
                "label": "Fixture",
                "ports": [{"id": "p", "direction": "in" if i else "out", **p}],
            }
        )
        if i:
            edges.append(
                {
                    "source": {"node": "0", "port": "p"},
                    "target": {"node": str(i), "port": "p"},
                }
            )
    return evaluate(Design(expected_head=None, nodes=nodes, connections=edges), False)[
        "findings"
    ]


@pytest.mark.parametrize(
    ("supply", "status"), [(4, "FAIL"), (5, "PASS"), (None, "UNKNOWN")]
)
def test_floor(supply, status):
    checks = findings(
        {"kind": "power", "voltage_v": supply},
        [{"kind": "power", "min_v": 5, "max_v": 6}],
    )
    item = next(f for f in checks if f["rule"] == "min_voltage")
    assert item["status"] == status
    assert item["measurement"]["margin"] == (None if supply is None else supply - 5)


def test_i2c():
    out = {"kind": "signal", "protocol": "I2C"}
    device = {**out, "address": 32}
    result = findings(out, [device, device, out, {"kind": "signal", "protocol": "SPI"}])
    result = [r for r in result if r["rule"] in {"bus_address", "protocol"}]
    assert [
        (r["rule"], r["status"]) for r in result if r["status"] != "TEST_REQUIRED"
    ] == [("bus_address", "UNKNOWN"), ("protocol", "FAIL"), ("bus_address", "FAIL")]
    assert [l["node"] for l in result[-1]["links"]] == ["0", "1", "2"]
    assert not any(
        f["status"] == "FAIL"
        for f in findings(out, [device, {**device, "address": 33}])
    )
    with pytest.raises(ValidationError):
        Port(id="x", kind="power", direction="in", min_v=7, max_v=6)
    with pytest.raises(ValidationError):
        Port(id="x", kind="signal", direction="in", protocol="I2C", address=127)


def test_trial_roundtrip(api):
    key = api.post("/api/projects", json={"name": "Trial"}).json()["_id"]
    path = "/api/projects/" + key
    rev = api.post(
        path + "/revisions",
        json={"expected_head": None, "nodes": [], "connections": []},
    ).json()["_id"]
    url = "/api/revisions/" + rev + "/csv"
    csv = "t_s,x_m,y_m\\n0,0,0\\n1,3,4\\n3,12,8".replace("\\n", "\n")
    meta = {"method": "manual", "reference_m": 1, "span_px": 50, "setup": "bench"}
    assert (
        api.post(
            url, json={"csv": csv, "provenance": {**meta, "span_px": 0}}
        ).status_code
        == 422
    )
    run = api.post(url, json={"csv": csv, "provenance": meta}).json()
    assert run["gap_s"] == 2 and run["distance_m"] == 5
    data = json.loads(api.get(path + "/export").json()["payload"])
    for old in [False, True]:
        if old:
            del data["revisions"][0]["provenance"]
        payload = json.dumps(data)
        copy = api.post(
            "/api/import", json={"payload": payload, "sha256": digest(payload)}
        ).json()
        trial = api.get("/api/revisions/" + copy["head"] + "/trials").json()[0]
        assert trial.get("provenance") == (None if old else meta)
        assert trial["distance_m"] == 5
