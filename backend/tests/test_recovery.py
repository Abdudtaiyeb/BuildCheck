from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import mongomock
import pytest
from buildcheck.models import Design, Project
from buildcheck.repo import Conflict, Repo


def test_interruption():
    db = mongomock.MongoClient().test
    repo = Repo(db)
    key = repo.create(Project(name="Cart"))["_id"]
    draft = Design(nodes=[], connections=[], expected_head=None)
    with (
        patch.object(
            db.projects, "update_one", side_effect=RuntimeError("Interrupted")
        ),
        pytest.raises(RuntimeError),
    ):
        repo.save(key, draft)
    restarted = Repo(db)
    head = restarted.get("projects", key)["head"]
    assert head == db.revisions.find_one()["_id"]
    with pytest.raises(Conflict):
        restarted.save(key, draft)
    draft = Design(nodes=[], connections=[], expected_head=head)

    def attempt(_):
        try:
            return restarted.save(key, draft)["number"]
        except Conflict:
            return None

    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(attempt, range(8)))
    assert results.count(2) == 1
    assert db.revisions.count_documents({}) == 2
