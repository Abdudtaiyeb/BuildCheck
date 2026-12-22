import pytest
from buildcheck.energy import Battery, estimate


def plan(**changes):
    base = {
        "capacity_wh": 10,
        "initial_wh": 8,
        "reserve_wh": 2,
        "charge_limit_w": 4,
        "discharge_limit_w": 5,
        "charge_efficiency": 0.8,
        "discharge_efficiency": 0.8,
        "phases": [{"seconds": 3600, "load_w": 4, "generation_w": 0}],
    }
    return Battery(**(base | changes))


def test_losses():
    data, status, _ = estimate(plan())
    assert status == "CONDITIONAL" and data["phase_end_wh"] == [3]


def test_limits_and_reserve():
    for p in (plan(discharge_limit_w=2), plan(initial_wh=4)):
        data, status, _ = estimate(p)
        assert status == "FAIL" and data["unserved_wh"] == pytest.approx(2.4)


def test_charge():
    data, _, _ = estimate(
        plan(phases=[{"seconds": 3600, "load_w": 1, "generation_w": 11}])
    )
    assert data["phase_end_wh"] == [10] and data["curtailed_wh"] == 7.5


def test_missing_and_invalid():
    assert estimate(plan(initial_wh=None))[1] == "UNKNOWN"
    assert estimate(plan(initial_wh=11))[1] == "FAIL"
    with pytest.raises(ValueError):
        plan(charge_efficiency=1.01)
