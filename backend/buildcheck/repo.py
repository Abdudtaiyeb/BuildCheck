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

        db.components.create_index([("key", 1), ("version", 1)], unique=True)

    def publish(self, component):
        last = self.db.components.find_one(
            {"key": component.key}, sort=[("version", -1)]
        )
        version = last["version"] + 1 if last else 1
        part = component.part.model_dump(exclude={"position", "based_on"})
        part["id"] = str(uuid4())
        doc = record(key=component.key, version=version, part=part)
        try:
            self.db.components.insert_one(doc)
        except DuplicateKeyError:
            raise Conflict from None
        return doc

    def get(self, collection, key):
        item = self.db[collection].find_one({"_id": str(key)})
        if not item:
            raise Missing
        if collection == "projects":
            # Unique insertion commits a revision. The head is a repairable pointer.
            head = item["head"]
            number = self.get("revisions", head)["number"] + 1 if head else 1
            pending = self.db.revisions.find_one(
                {"project_id": item["_id"], "number": number, "parent": head},
                {"_id": 1},
            )
            if pending:
                self.db.projects.update_one(
                    {"_id": item["_id"], "head": head},
                    {"$set": {"head": pending["_id"]}},
                )
                item = self.db.projects.find_one({"_id": item["_id"]})
        return item

    def history(self, key, before):
        head = self.get("projects", key)["head"]
        if not head:
            return []
        latest = self.get("revisions", head)["number"]
        return list(
            self.db.revisions.find(
                {"project_id": str(key), "number": {"$lte": min(latest, before - 1)}},
                {"number": 1, "created_at": 1},
            )
            .sort("number", -1)
            .limit(50)
        )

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
        self.db.projects.update_one(
            {"_id": str(key), "head": head}, {"$set": {"head": revision["_id"]}}
        )
        # A concurrent reader may already have advanced the pointer.
        return revision
