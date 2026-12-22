"""Optional authenticated integration test against a disposable mongod only."""

import secrets
import socket
import subprocess
from contextlib import contextmanager
from pathlib import Path

import pytest
from buildcheck.main import local
from fastapi.testclient import TestClient
from pymongo import MongoClient

binary = Path(__file__).resolve().parents[2] / ".local" / "mongod"


@pytest.mark.skipif(not binary.is_file(), reason="Optional .local/mongod unavailable")
def test_restart(tmp_path, monkeypatch):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    password = secrets.token_urlsafe()
    monkeypatch.setenv("BUILDCHECK_USER", "tester")
    monkeypatch.setenv("BUILDCHECK_PASSWORD", password)

    @contextmanager
    def server():
        proc = subprocess.Popen(
            [
                str(binary),
                "--port",
                str(port),
                "--bind_ip",
                "127.0.0.1",
                "--auth",
                "--dbpath",
                str(tmp_path),
                "--logpath",
                str(tmp_path / "server.log"),
                "--nounixsocket",
            ]
        )
        try:
            with MongoClient(
                "127.0.0.1", port, serverSelectionTimeoutMS=8000
            ) as client:
                client.admin.command("ping")
                assert proc.poll() is None
                yield client
        finally:
            proc.terminate()
            proc.wait(timeout=20)

    from pymongo.monitoring import CommandListener

    commands = []

    class Monitor(CommandListener):
        def started(self, event):
            if event.command_name in {"aggregate", "find", "getMore", "createIndexes"}:
                commands.append(event.command_name)

        def succeeded(self, event):
            pass

        def failed(self, event):
            pass

    monkeypatch.setattr(
        "buildcheck.main.MongoClient",
        lambda *a, **kw: MongoClient(*a, event_listeners=[Monitor()], **kw),
    )

    def session():
        return TestClient(
            local("test", port=port),
            base_url="http://127.0.0.1:8765",
            headers={"X-Session": "test"},
        )

    with server() as client:
        admin = secrets.token_urlsafe()
        client.admin.command(
            "createUser", "setup", pwd=admin, roles=["userAdminAnyDatabase"]
        )
        with MongoClient(
            "127.0.0.1", port, username="setup", password=admin, authSource="admin"
        ) as setup:
            setup.buildcheck.command(
                "createUser", "tester", pwd=password, roles=["readWrite"]
            )
        with session() as api:
            project = api.post("/api/projects", json={"name": "Test cart"}).json()
            path = "/api/projects/" + project["_id"]
            draft = {"nodes": [], "connections": [], "expected_head": None}
            first = api.post(path + "/revisions", json=draft).json()
            second = api.post(
                path + "/revisions", json=dict(draft, expected_head=first["_id"])
            ).json()
            assert api.post(path + "/revisions", json=draft).status_code == 409
        # Recreate the persisted state left by a stop between insert and head update.
        with MongoClient(
            "127.0.0.1",
            port,
            username="tester",
            password=password,
            authSource="buildcheck",
        ) as db:
            db.buildcheck.projects.update_one(
                {"_id": project["_id"]}, {"$set": {"head": first["_id"]}}
            )
    with server(), session() as api:

        def summary():
            return api.get("/api/dashboard").json()["items"][0]

        assert summary()["head"] == second["_id"]
        api.post("/api/revisions/" + first["_id"] + "/validate")
        assert summary()["state"] == "Outdated"
        api.post("/api/revisions/" + second["_id"] + "/validate")
        assert summary()["check"]["revision_id"] == second["_id"]
        assert api.get(path).json()["head"] == second["_id"]
        assert api.get("/api/revisions/" + first["_id"]).json() == first

        assert [r["number"] for r in api.get(path + "/revisions").json()] == [2, 1]
        assert (
            api.post(
                path + "/revisions", json=dict(draft, expected_head=first["_id"])
            ).status_code
            == 409
        )
        assert (
            api.post(
                path + "/revisions", json=dict(draft, expected_head=second["_id"])
            ).json()["number"]
            == 3
        )

        # Compare the equivalent current-check lookup using existing endpoints.
        for i in range(11):
            key = api.post("/api/projects", json={"name": f"Fixture {i}"}).json()["_id"]
            rev = api.post(f"/api/projects/{key}/revisions", json=draft).json()["_id"]
            api.post(f"/api/revisions/{rev}/validate")
        commands.clear()
        projects = api.get("/api/projects?limit=12").json()
        for p in projects:
            assert (
                api.get("/api/revisions/" + p["head"] + "/latest-check").status_code
                == 200
            )
        assert commands == ["find"] * 25
        commands.clear()
        page = api.get("/api/dashboard?limit=12").json()
        assert len(page["items"]) == 12
        assert commands == ["aggregate"]
        assert sum(p["state"] == "Outdated" for p in page["items"]) == 1
