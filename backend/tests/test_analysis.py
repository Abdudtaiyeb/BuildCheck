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


def test_rover_bench():
    d = Design(
        expected_head=None,
        connections=[],
        nodes=[{"id": "a", "label": "Cart", "mass_kg": 2, "cost_inr": 100}],
        budget_inr=100,
        wheel_radius_m=0.05,
        loaded_rpm=60,
        incline_deg=30,
        rolling_coefficient=0.02,
    )
    r = evaluate(d, True)
    assert r["metrics"]["ideal_speed_m_s"] == pytest.approx(0.314159265)
    assert r["metrics"]["grade_force_n"] == pytest.approx(9.80665)
    assert r["metrics"]["total_wheel_torque_nm"] == pytest.approx(
        0.05 * (9.80665 + 0.02 * 2 * 9.80665 * 3**0.5 / 2)
    )
    assert next(f["status"] for f in r["findings"] if f["rule"] == "budget") == "PASS"
    with pytest.raises(ValueError):
        Design(**(d.model_dump() | {"wheel_radius_m": 0}))


def test_partial_budget():
    d = Design(
        expected_head=None,
        connections=[],
        nodes=[
            {"id": "a", "label": "Wheel", "cost_inr": 200},
            {"id": "b", "label": "Frame"},
        ],
        budget_inr=150,
    )
    for budget, status in [(150, "FAIL"), (300, "UNKNOWN")]:
        d.budget_inr = budget
        assert (
            next(
                f["status"]
                for f in evaluate(d, False)["findings"]
                if f["rule"] == "budget"
            )
            == status
        )
