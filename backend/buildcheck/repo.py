from datetime import UTC, datetime
from uuid import uuid4

from bson import BSON
from pymongo.errors import DuplicateKeyError


class Conflict(Exception):
    pass


class Missing(Exception):
    pass


class TooLarge(Exception):
    pass


def record(**fields):
    return dict(
        _id=str(uuid4()),
        created_at=datetime.now(UTC).isoformat(),
        schema_version=1,
        **fields,
    )


class Repo:
    def __init__(self, db):
        self.db = db
        db.revisions.create_index([("project_id", 1), ("number", 1)], unique=True)

    def get(self, collection, key):
        item = self.db[collection].find_one({"_id": str(key)})
        if not item:
            raise Missing
        return item

    def create(self, data):
        project = record(**data.model_dump(), head=None)
        self.db.projects.insert_one(project)
        return project

    def save(self, key, data):
        project = self.get("projects", key)
        head = project["head"]
        if head != data.model_dump(mode="json")["expected_head"]:
            raise Conflict
        number = self.get("revisions", head)["number"] + 1 if head else 1
        revision = record(
            project_id=str(key),
            number=number,
            parent=head,
            design=data.model_dump(exclude={"expected_head"}),
        )
        if len(BSON.encode(revision)) > 2 * 1024**2:
            raise TooLarge
        try:
            self.db.revisions.insert_one(revision)
        except DuplicateKeyError:
            raise Conflict from None
        changed = self.db.projects.update_one(
            {"_id": str(key), "head": head}, {"$set": {"head": revision["_id"]}}
        )
        if not changed.matched_count:
            raise Conflict
        return revision
