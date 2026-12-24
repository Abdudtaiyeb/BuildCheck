"""Portable saved designs and SI trial samples. Import always creates a copy."""

import hashlib
from typing import Literal

from bson import BSON
from pydantic import Field

from .base import Model
from .engine import analyze
from .models import Design, Project, Provenance
from .repo import Conflict, TooLarge, record

LIMIT = 12 * 1024 * 1024
LEGACY_FIELDS = {"project": {"discipline", "project_type"}}


class Archive(Model):
    payload: str = Field(max_length=LIMIT)
    sha256: str = Field(pattern="^[a-f0-9]{64}$")


class Snapshot(Model):
    design: Design
    provenance: list[Provenance | None] | None = Field(default=None, max_length=500)
    trials: list[str] = Field(max_length=500)


class History(Model):
    format: Literal["buildcheck-1"]
    project: Project
    revisions: list[Snapshot] = Field(min_length=1, max_length=500)


def digest(payload):
    return hashlib.sha256(payload.encode()).hexdigest()


def export_project(repo, key, *, legacy=False):
    project = repo.get("projects", key)
    if not project["head"]:
        raise Conflict
    count = repo.get("revisions", project["head"])["number"]
    if count > 500:
        raise TooLarge
    snapshots = []
    size = 0
    total_trials = 0
    parent = None
    for rev in repo.db.revisions.find(
        {"project_id": str(key), "number": {"$lte": count}}
    ).sort("number", 1):
        if rev["parent"] != parent or rev["number"] != len(snapshots) + 1:
            raise Conflict
        parent = rev["_id"]
        trials = []
        provenance = []
        size += len(BSON.encode(rev))
        for run in repo.db.runs.find(
            {"revision_id": parent, "samples": {"$exists": True}}
        ).sort("created_at", 1):
            if "trace" not in run:
                raise ValueError("Legacy trial has no source coordinates")
            csv = "t_s,x_m,y_m\n" + "\n".join(
                ",".join(map(str, row)) for row in run["trace"]
            )
            size += len(csv)
            total_trials += 1
            if len(csv) > 500000 or total_trials > 2000:
                raise TooLarge
            if size > LIMIT or len(trials) >= 500:
                raise TooLarge
            trials.append(csv)
            provenance.append(run.get("provenance"))
        if size > LIMIT:
            raise TooLarge
        snapshots.append(
            Snapshot(
                design=Design(expected_head=None, **rev["design"]),
                trials=trials,
                provenance=provenance if any(provenance) else None,
            )
        )
    if parent != project["head"]:
        raise Conflict
    history = History(
        format="buildcheck-1",
        project=Project.from_record(project),
        revisions=snapshots,
    )
    payload = history.model_dump_json(exclude=LEGACY_FIELDS if legacy else None)
    if len(payload.encode()) > LIMIT:
        raise TooLarge
    return Archive(payload=payload, sha256=digest(payload))


def restore(repo, archive):
    if len(archive.payload.encode()) > LIMIT:
        raise TooLarge
    if digest(archive.payload) != archive.sha256:
        raise ValueError("Checksum mismatch")
    history = History.model_validate_json(archive.payload)
    project = record(
        name=history.project.name[:73] + " (copy)",
        **history.project.model_dump(exclude={"name"}),
        head=None,
    )
    revisions = []
    runs = []
    for number, snap in enumerate(history.revisions, 1):
        if snap.design.expected_head is not None:
            raise ValueError("Unexpected reference")
        rev = record(
            project_id=project["_id"],
            number=number,
            parent=project["head"],
            design=snap.design.model_dump(exclude={"expected_head"}),
        )
        if len(BSON.encode(rev)) > 2 * 1024**2:
            raise TooLarge
        revisions.append(rev)
        project["head"] = rev["_id"]
        if snap.provenance is not None and len(snap.provenance) != len(snap.trials):
            raise ValueError("Trial metadata count mismatch")
        for i, raw in enumerate(snap.trials):
            if len(raw) > 500000 or len(runs) >= 2000:
                raise TooLarge
            run = record(revision_id=rev["_id"], **analyze(raw, capture=True))
            if snap.provenance and snap.provenance[i]:
                run["provenance"] = snap.provenance[i].model_dump()
            if len(BSON.encode(run)) > 2 * 1024**2:
                raise TooLarge
            runs.append(run)
    # Stage all validated documents under fresh UUIDs. Publish only after every insert.
    repo.db.revisions.insert_many(revisions)
    if runs:
        repo.db.runs.insert_many(runs)
    repo.db.projects.insert_one(project)
    return project
