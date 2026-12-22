import pytest
from buildcheck.backup import backup, read, recover, snapshot, verify
from buildcheck.models import Design, Project
from buildcheck.repo import Repo, record
from buildcheck.storage import BINARY, storage


@pytest.mark.skipif(not BINARY.exists(), reason="MongoDB required")
def test_backup_roundtrip(tmp_path):
    path = tmp_path / "copy.bcheck"
    with storage(tmp_path / "original") as db:
        repo = Repo(db)
        p = repo.create(Project(name="Bench"))
        r = repo.save(p["_id"], Design(nodes=[], connections=[], expected_head=None))
        db.runs.insert_one(record(revision_id=r["_id"], findings=[], engine="example"))
        db.components.insert_one(
            record(key="wheel", version=1, part={"id": "wheel", "label": "Wheel"})
        )
        backup(db, path)
        with pytest.raises(FileExistsError):
            backup(db, path)
    assert path.stat().st_mode & 0o777 == 0o600
    data = read(path)
    target = tmp_path / "copy"
    recover(data, target)
    with pytest.raises(FileExistsError):
        recover(data, target)
    with storage(target / "BuildCheck-v2" / "BuildCheck") as db:
        assert snapshot(db) == data
    data["runs"][0]["revision_id"] = "missing"
    with pytest.raises(ValueError):
        verify(data)
    path.write_bytes(path.read_bytes()[:-1])
    with pytest.raises(ValueError):
        read(path)


def test_v1_isolation(tmp_path, monkeypatch):
    from buildcheck.storage import workspace

    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path))
    old = tmp_path / "BuildCheck"
    old.mkdir()
    assert workspace() == tmp_path / "BuildCheck-v2" / "BuildCheck"
    assert not workspace().is_relative_to(old)


def test_reject_bad_trial():
    project = record(name="Bench", domain="generic", head=None)
    rev = record(
        project_id=project["_id"],
        design={"nodes": [], "connections": []},
        number=1,
        parent=None,
    )
    project["head"] = rev["_id"]
    trial = record(revision_id=rev["_id"], samples=2, trace=[[0, 0, 0], [1, 3, 4]])
    data = {
        "projects": [project],
        "revisions": [rev],
        "runs": [trial],
        "components": [],
    }
    verify(data)
    trial["trace"][1][0] = 0
    with pytest.raises(ValueError):
        verify(data)
    trial["trace"][1][0] = 1
    trial["provenance"] = {"method": "manual", "span_px": 0, "reference_m": 1}
    with pytest.raises(ValueError):
        verify(data)
