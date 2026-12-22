import os
import signal
import subprocess

import pytest
from buildcheck.storage import BINARY, storage

pytestmark = pytest.mark.skipif(not BINARY.exists(), reason="Requires local mongod")


def test_lock_permissions(tmp_path, monkeypatch):
    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path))
    with storage() as db:
        assert db.command("connectionStatus")["authInfo"]["authenticatedUsers"] == [
            {"user": "app", "db": "buildcheck"}
        ]
        with pytest.raises(SystemExit, match="already running"), storage():
            pass
        home = tmp_path / "BuildCheck-v2" / "BuildCheck"
        assert home.stat().st_mode & 0o777 == 0o700
        assert (home / "accounts.json").stat().st_mode & 0o777 == 0o600


def test_restart_launcher(tmp_path):
    import httpx

    root = BINARY.parents[1]

    def launch():
        proc = subprocess.Popen(
            [root / "BuildCheck", "--persistent", "--browser"],
            env={**os.environ, "XDG_DATA_HOME": str(tmp_path)},
            stdout=subprocess.PIPE,
            text=True,
        )
        line = proc.stdout.readline()
        if not line.startswith("Open "):
            raise RuntimeError("Launcher failed")
        base, token = line.strip()[5:].split("#")
        return proc, httpx.Client(
            base_url=base + "api/", headers={"X-Session": token}, trust_env=False
        )

    def stop(p):
        p.send_signal(signal.SIGINT)
        assert p.wait(timeout=45) == 0

    p, api = launch()
    try:
        with api:
            project = api.post("projects", json={"name": "Restart"}).json()
            path = "projects/" + project["_id"] + "/revisions"
            draft = {"expected_head": None, "nodes": [], "connections": []}
            first = api.post(path, json=draft).json()
            draft["expected_head"] = first["_id"]
            second = api.post(path, json=draft).json()
    finally:
        stop(p)
    p, api = launch()
    try:
        with api:
            assert [r["_id"] for r in api.get(path).json()] == [
                second["_id"],
                first["_id"],
            ]
            assert api.get("revisions/" + first["_id"]).json() == first
    finally:
        stop(p)
