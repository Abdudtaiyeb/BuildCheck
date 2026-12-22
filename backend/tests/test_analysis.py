import pytest
from buildcheck.engine import analyze, evaluate
from buildcheck.models import Design


def test_csv():
    assert analyze("t_s,x_m,y_m\n0,0,0\n1,3,4\n3,12,8") == {
        "samples": 3,
        "distance_m": 5,
        "observed_s": 1,
        "gap_s": 2,
    }
    for row in ("0,0,1", "1,nan,2", "1,0"):
        with pytest.raises(ValueError):
            analyze("t_s,x_m,y_m\n0,0,0\n" + row)


def test_unknown():
    d = Design(expected_head=None, nodes=[], connections=[])
    assert evaluate(d, True)["metrics"]["mass_kg"] is None
    assert all(f["status"] == "UNKNOWN" for f in evaluate(d, True)["findings"])


@pytest.mark.parametrize(
    ("a", "b", "status"),
    [
        (0.1, 0.2, "PASS"),
        (0.2, 0.2, "FAIL"),
        (0.4, None, "FAIL"),
        (0.1, None, "UNKNOWN"),
    ],
)
def test_combined_current(a, b, status):
    nodes = [
        {
            "id": "s",
            "label": "Source",
            "ports": [
                {"id": "out", "kind": "power", "direction": "out", "current_a": 0.3}
            ],
        }
    ]
    edges = []
    for key, current in [("a", a), ("b", b)]:
        nodes.append(
            {
                "id": key,
                "label": key,
                "ports": [
                    {
                        "id": "in",
                        "kind": "power",
                        "direction": "in",
                        "current_a": current,
                    }
                ],
            }
        )
        edges.append(
            {
                "source": {"node": "s", "port": "out"},
                "target": {"node": key, "port": "in"},
            }
        )
    result = evaluate(Design(expected_head=None, nodes=nodes, connections=edges), False)
    assert [f["status"] for f in result["findings"] if f["rule"] == "current"] == [
        status
    ]
    assert sum(result["counts"].values()) == len(result["findings"])
