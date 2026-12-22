import csv
from fastapi import Body, HTTPException
from .engine import evaluate, analyze
from .repo import record
import os, secrets
from uuid import UUID
from fastapi import FastAPI, Request, Query
from fastapi.responses import JSONResponse
from pymongo import MongoClient
from pymongo.errors import PyMongoError
from .models import Project, Design
from .repo import Repo, Missing, Conflict, TooLarge


def create_app(db, token):
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        host = request.headers.get("host")
        origin = request.headers.get("origin")
        if host != "127.0.0.1:8765" or origin not in (None, "http://127.0.0.1:8765"):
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
        (TooLarge, 413, "Revision too large"),
        (PyMongoError, 503, "Database unavailable"),
    ]:
        app.add_exception_handler(error, handler(status, message))

    @app.get("/api/health")
    def health():
        db.command("ping")
        return {"ready": True}

    @app.post("/api/projects", status_code=201)
    def create(data: Project):
        return Repo(db).create(data)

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
        return Repo(db).get("projects", key)

    @app.post("/api/projects/{key}/revisions", status_code=201)
    def save(key: UUID, data: Design):
        return Repo(db).save(key, data)

    @app.get("/api/revisions/{key}")
    def revision(key: UUID):
        return Repo(db).get("revisions", key)

    @app.post("/api/revisions/{key}/validate")
    def validate(key: UUID):
        repo = Repo(db)
        rev = repo.get("revisions", key)
        project = repo.get("projects", rev["project_id"])
        design = Design(expected_head=rev["parent"], **rev["design"])
        run = record(
            revision_id=str(key), **evaluate(design, project["domain"] == "rover")
        )
        db.runs.insert_one(run)
        return run

    @app.get("/api/runs/{key}")
    def run(key: UUID):
        return Repo(db).get("runs", key)

    @app.post("/api/revisions/{key}/csv")
    def experiment(key: UUID, raw: str = Body(max_length=100000)):
        Repo(db).get("revisions", key)
        try:
            result = analyze(raw)
        except (ValueError, csv.Error) as exc:
            raise HTTPException(422, str(exc)) from None
        run = record(revision_id=str(key), **result)
        db.runs.insert_one(run)
        return run

    return app


def local(token):
    client = MongoClient(
        "127.0.0.1",
        27017,
        username=os.environ["BUILDCHECK_USER"],
        password=os.environ["BUILDCHECK_PASSWORD"],
        authSource="buildcheck",
        directConnection=True,
        serverSelectionTimeoutMS=2000,
    )
    return create_app(client.buildcheck, token)
