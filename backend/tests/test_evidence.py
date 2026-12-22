from buildcheck.engine import evaluate
from buildcheck.models import Design


def snapshot(destination="b", demand=None):
    return Design(
        expected_head=None,
        nodes=[
            {
                "id": "a",
                "label": "Same",
                "ports": [
                    {
                        "id": "port",
                        "direction": "out",
                        "kind": "power",
                        "voltage_v": 9,
                        "current_a": 1,
                    }
                ],
            },
            {
                "id": "b",
                "label": "Same",
                "ports": [
                    {
                        "id": "port",
                        "direction": "in",
                        "kind": "power",
                        "max_v": 5,
                        "current_a": demand,
                    }
                ],
            },
        ],
        connections=[
            {
                "source": {"node": "a", "port": "port"},
                "target": {"node": destination, "port": "port"},
            }
        ],
    )


def test_evidence_uses_ids_even_for_duplicate_labels():
    design = snapshot(demand=0.25)
    run = evaluate(design, False)
    assert run == evaluate(design, False)
    voltage, current = run["findings"][:2]
    assert voltage["rule_version"] == run["engine"] == "1.2"
    assert voltage["links"] == [
        {"node": "a", "port": "port"},
        {"node": "b", "port": "port"},
    ]
    assert voltage["measurement"] == {
        "actual": 9,
        "limit": 5,
        "margin": -4,
        "unit": "V",
        "lower_bound": False,
    }
    assert current["measurement"]["margin"] == 0.75


def test_dangling_endpoints_do_not_become_links():
    wiring, unused = evaluate(snapshot("missing"), False)["findings"][:2]
    assert wiring["links"] == [{"node": "a", "port": "port"}]
    assert unused["links"] == [{"node": "b", "port": "port"}]


def test_missing_demand_has_no_invented_margin():
    result = evaluate(snapshot(), False)["findings"][1]
    assert result["status"] == "UNKNOWN"
    assert result["measurement"]["actual"] is None
    assert result["measurement"]["margin"] is None
