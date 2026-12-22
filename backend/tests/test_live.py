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
