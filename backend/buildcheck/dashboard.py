"""Read-only dashboard. A committed revision may precede its head pointer."""

import re
from typing import Literal

from fastapi import APIRouter, Query

from .engine import ENGINE_VERSION
from .models import Discipline, ProjectType

ORDER = {
    "newest": [("created_at", -1), ("_id", -1)],
    "oldest": [("created_at", 1), ("_id", 1)],
    "name": [("name", 1), ("_id", 1)],
}
CHECK = {"created_at": 1, "revision_id": 1, "counts": 1, "engine": 1}


def pipeline(match, sort, offset, limit):
    # Page before joining. Only the last validation of each revision is a candidate.
    checks = {
        "from": "runs",
        "localField": "_id",
        "foreignField": "revision_id",
        "as": "checks",
        "pipeline": [
            {"$match": {"findings": {"$exists": True}}},
            {"$sort": {"created_at": -1, "_id": -1}},
            {"$limit": 1},
            {"$project": CHECK},
        ],
    }
    history = {
        "from": "revisions",
        "localField": "_id",
        "foreignField": "project_id",
        "as": "summary",
        "pipeline": [
            {"$project": {"number": 1}},
            {"$lookup": checks},
            {"$set": {"check": {"$arrayElemAt": ["$checks", 0]}}},
            {"$project": {"checks": 0}},
            {
                "$facet": {
                    "latest": [{"$sort": {"number": -1}}, {"$limit": 1}],
                    "last": [
                        {"$match": {"check._id": {"$exists": True}}},
                        {"$sort": {"check.created_at": -1, "check._id": -1}},
                        {"$limit": 1},
                    ],
                }
            },
        ],
    }
    return [
        {"$match": match},
        {"$sort": dict(sort)},
        {"$skip": offset},
        {"$limit": limit + 1},
        {"$lookup": history},
    ]


def memory_page(db, match, sort, offset, limit):
    """The in-memory demo lacks pipeline lookups. Batch its three collections."""
    page = list(db.projects.find(match).sort(sort).skip(offset).limit(limit + 1))
    ids = [p["_id"] for p in page]
    revs = {
        r["_id"]: r
        for r in db.revisions.find(
            {"project_id": {"$in": ids}}, {"number": 1, "project_id": 1}
        )
    }
    for c in db.runs.find(
        {"revision_id": {"$in": list(revs)}, "findings": {"$exists": True}}, CHECK
    ).sort(ORDER["newest"]):
        revs[c["revision_id"]].setdefault("check", c)
    groups = {key: [] for key in ids}
    for r in revs.values():
        groups[r["project_id"]].append(r)
    for p in page:
        rows = groups[p["_id"]]
        checked = [r for r in rows if "check" in r]
        p["summary"] = [
            {
                "latest": sorted(rows, key=lambda r: r["number"])[-1:],
                "last": sorted(
                    checked, key=lambda r: (r["check"]["created_at"], r["check"]["_id"])
                )[-1:],
            }
        ]
    return page


def card(project):
    summary = next(iter(project.pop("summary")), {})
    rev = next(iter(summary.get("latest", [])), {})
    last = next(iter(summary.get("last", [])), {})
    check = rev.get("check")
    if not rev:
        state = "Draft"
    elif not check:
        state = "Outdated" if last else "Unchecked"
    elif check.get("engine") != ENGINE_VERSION:
        state = "Older engine"
    elif check.get("counts", {}).get("FAIL"):
        state = "Failures"
    else:
        state = "Checked"
    return {
        "discipline": "General",
        "project_type": "general",
        **project,
        "head": rev.get("_id"),
        "number": rev.get("number"),
        "state": state,
        "check": check,
        "last_number": last.get("number"),
        "last_at": last.get("check", {}).get("created_at"),
    }


def dashboard_router(db):
    routes = APIRouter()

    @routes.get("/api/dashboard")
    def dashboard(
        q: str = Query("", max_length=80),
        discipline: Discipline | None = None,
        project_type: ProjectType | None = None,
        domain: Literal["all", "generic", "rover"] = "all",
        order: Literal["newest", "oldest", "name"] = "newest",
        offset: int = Query(0, ge=0),
        limit: int = Query(12, ge=1, le=50),
    ):
        match = {}
        if q.strip():
            match["name"] = {"$regex": re.escape(q.strip()), "$options": "i"}
        if domain != "all":
            match["domain"] = domain
        for key, value, default in (
            ("discipline", discipline, "General"),
            ("project_type", project_type, "general"),
        ):
            if value is not None:
                # MongoDB null matches an absent field on legacy documents.
                match[key] = {"$in": [default, None]} if value == default else value
        args = (match, ORDER[order], offset, limit)
        if type(db).__module__.startswith("mongomock"):
            page = memory_page(db, *args)
        else:
            page = list(db.projects.aggregate(pipeline(*args)))
        return {"items": [card(p) for p in page[:limit]], "more": len(page) > limit}

    return routes
