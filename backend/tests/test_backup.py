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
    with storage(target / "BuildCheck") as db:
        assert snapshot(db) == data
    data["runs"][0]["revision_id"] = "missing"
    with pytest.raises(ValueError):
        verify(data)
    path.write_bytes(path.read_bytes()[:-1])
    with pytest.raises(ValueError):
        read(path)
