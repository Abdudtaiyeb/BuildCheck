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
