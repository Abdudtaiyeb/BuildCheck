import csv
import os
import secrets
from typing import Annotated
from uuid import UUID

from fastapi import Body, FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import Field
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from .dashboard import dashboard_router
from .engine import analyze, evaluate
from .models import Component, Design, Project, TrialInput
from .portable import Archive, digest, export_project, restore
from .repo import Conflict, Missing, Repo, TooLarge, record
from .templates import BY_SLUG, EXAMPLES, ORIGINAL_KITS, project_options


def create_app(db, token, demo=False):
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    repo = Repo(db)
    db.runs.create_index([("revision_id", 1), ("created_at", -1), ("_id", -1)])
    db.projects.create_index([("created_at", -1), ("_id", -1)])
    app.include_router(dashboard_router(db))

    @app.middleware("http")
    async def guard(request: Request, call_next):
        host = request.headers.get("host")
        origin = request.headers.get("origin")
        expected = getattr(app.state, "host", "127.0.0.1:8765")
        if host != expected or origin not in (None, "http://" + expected):
            return JSONResponse({"detail": "Invalid host or origin"}, 403)
        if request.url.path.startswith("/api/") and not secrets.compare_digest(
            request.headers.get("x-session", "").encode(), token.encode()
        ):
            return JSONResponse({"detail": "Session required"}, 401)
        return await call_next(request)

    def handler(status, message):
        async def respond(request, exc):
            return JSONResponse({"detail": message}, status)

        return respond

    for error, status, message in [
        (Missing, 404, "Missing record"),
        (Conflict, 409, "Revision conflict. Reopen project."),
        (TooLarge, 413, "Revision or project archive exceeds limits"),
        (PyMongoError, 503, "Database unavailable"),
    ]:
        app.add_exception_handler(error, handler(status, message))

    app.get("/api/project-options")(project_options)

    @app.get("/api/templates")
    def templates():
        return [item.preview() for item in EXAMPLES]

    @app.get("/api/templates/{slug}")
    def template(slug: str):
        if slug not in BY_SLUG:
            raise HTTPException(404, "Unknown template")
        return BY_SLUG[slug].archive()

    @app.get("/api/health")
    def health():
        db.command("ping")
        return {
            "ready": True,
            "mode": "Temporary demo · data lost on exit" if demo else "Local MongoDB",
        }

    @app.get("/api/components")
    def components(offset: int = Query(0, ge=0), key: str | None = None):
        return list(
            db.components.find({"key": key} if key else {})
            .sort([("created_at", -1), ("_id", 1)])
            .skip(offset)
            .limit(50)
        )

    @app.get("/api/components/{identifier}")
    def component(identifier: UUID):
        return repo.get("components", identifier)

    @app.post("/api/components", status_code=201)
    def publish(data: Component):
        return repo.publish(data)

    @app.get("/api/projects/{key}/export")
    def export(key: UUID, legacy: bool = False):
        try:
            return export_project(repo, key, legacy=legacy)
        except ValueError as exc:
            raise HTTPException(
                422,
                "Unable to export incomplete history or a legacy trial without samples",
            ) from exc

    @app.post("/api/import", status_code=201)
    def import_copy(data: Archive):
        try:
            kit = ORIGINAL_KITS.get(data.sha256)
            if kit and digest(data.payload) == data.sha256:
                data = kit.archive()
            return restore(repo, data)
        except (ValueError, csv.Error, OverflowError) as exc:
            raise HTTPException(
                422, "Invalid project file, checksum or trial data"
            ) from exc

    @app.post("/api/projects", status_code=201)
    def create(data: Project):
        return repo.create(data)

    @app.get("/api/projects")
    def projects(offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100)):
        return list(
            db.projects.find()
            .sort([("created_at", -1), ("_id", 1)])
            .skip(offset)
            .limit(limit)
        )

    @app.get("/api/projects/{key}")
    def project(key: UUID):
        return repo.get("projects", key)

    @app.get("/api/projects/{key}/revisions")
    def history(key: UUID, before: int = Query(2**53, ge=1, le=2**53)):
        return repo.history(key, before)

    @app.post("/api/projects/{key}/revisions", status_code=201)
    def save(key: UUID, data: Design):
        return repo.save(key, data)

    @app.get("/api/revisions/{key}")
    def revision(key: UUID):
        return repo.get("revisions", key)

    @app.post("/api/revisions/{key}/validate")
    def validate(key: UUID):
        rev = repo.get("revisions", key)
        project = repo.get("projects", rev["project_id"])
        design = Design(expected_head=rev["parent"], **rev["design"])
        run = record(
            revision_id=str(key), **evaluate(design, project["domain"] == "rover")
        )
        db.runs.insert_one(run)
        return run

    @app.get("/api/revisions/{key}/latest-check")
    def latest_check(key: UUID):
        repo.get("revisions", key)
        return db.runs.find_one(
            {"revision_id": str(key), "findings": {"$exists": True}},
            sort=[("created_at", -1), ("_id", -1)],
        )

    @app.get("/api/runs/{key}")
    def run(key: UUID):
        return repo.get("runs", key)

    @app.get("/api/projects/{key}/reports/{run_id}")
    def report(key: UUID, run_id: UUID):
        run = repo.get("runs", run_id)
        revision = repo.get("revisions", run["revision_id"])
        if revision["project_id"] != str(key):
            raise Missing
        project = repo.get("projects", key)
        return {
            "format": "buildcheck-report-1",
            "project": {
                "id": str(key),
                **Project.from_record(project).model_dump(),
            },
            "revision": revision,
            "run": run,
            "limitations": [
                "Educational estimate only. No safety approval.",
                "Steady rolling resistance assumes constant coefficient and level ground unless an incline is entered.",
                "XY samples use metres and seconds. Intervals over one second are excluded. Calibration is unverified.",
            ],
        }

    @app.get("/api/revisions/{key}/trials")
    def trials(key: UUID):
        repo.get("revisions", key)
        return list(
            db.runs.find(
                {"revision_id": str(key), "samples": {"$exists": True}}, {"trace": 0}
            )
            .sort("created_at", -1)
            .limit(20)
        )

    @app.post("/api/revisions/{key}/csv")
    def experiment(
        key: UUID,
        raw: Annotated[Annotated[str, Field(max_length=100000)] | TrialInput, Body()],
    ):
        repo.get("revisions", key)
        try:
            result = analyze(raw if isinstance(raw, str) else raw.csv, capture=True)
            if isinstance(raw, TrialInput):
                result["provenance"] = raw.provenance.model_dump()
        except (ValueError, csv.Error) as exc:
            raise HTTPException(422, str(exc)) from None
        run = record(revision_id=str(key), **result)
        db.runs.insert_one(run)
        return run

    return app


def local(token, port=27017):
    client = MongoClient(
        "127.0.0.1",
        port,
        username=os.environ["BUILDCHECK_USER"],
        password=os.environ["BUILDCHECK_PASSWORD"],
        authSource="buildcheck",
        directConnection=True,
        serverSelectionTimeoutMS=2000,
    )
    return create_app(client.buildcheck, token)
