"""Run from the source root with the local venv. Only disposable data is used."""

import os
import signal
import socket
import subprocess
import tempfile
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit

import httpx

V1 = Path(".local/archive/releases/linux-v1/BuildCheck/BuildCheck").resolve()
if not V1.exists():
    V1 = Path("dist/linux-v1/BuildCheck/BuildCheck").resolve()
V2 = Path("dist/linux-v2/BuildCheck/BuildCheck").resolve()


def cmd(binary, root, *args, reject=False):
    result = subprocess.run(
        [binary, *args],
        env={**os.environ, "XDG_DATA_HOME": str(root)},
        capture_output=True,
        check=False,
        timeout=75,
    )
    if (result.returncode != 0) != reject:
        raise RuntimeError(
            f"Unexpected result from {args[0]} (exit {result.returncode})"
        )


@contextmanager
def server(binary, root):
    with subprocess.Popen(
        [binary, "--persistent", "--browser"],
        env={**os.environ, "XDG_DATA_HOME": str(root)},
        stdout=subprocess.PIPE,
        text=True,
    ) as child:
        url = None
        try:
            line = child.stdout.readline()
            if not line.startswith("Open "):
                raise RuntimeError("Persistent startup failed")
            url = urlsplit(line.split()[1])
            assert url.hostname == "127.0.0.1" and url.fragment
            with httpx.Client(
                base_url=f"http://127.0.0.1:{url.port}/api/",
                trust_env=False,
                timeout=15,
            ) as client:
                assert client.get("health").status_code == 401
                client.headers["X-Session"] = url.fragment
                assert client.get("health").json()["ready"]
                assert (
                    client.get(
                        "health", headers={"Origin": "https://example.invalid"}
                    ).status_code
                    == 403
                )
                yield client
        finally:
            if child.poll() is None:
                child.send_signal(signal.SIGINT)
            assert child.wait(timeout=50) == 0
        with socket.socket() as check:
            assert check.connect_ex(("127.0.0.1", url.port)) != 0


def main(root):
    old = root / "old"
    dst = root / "upgraded"
    first = root / "v1.bcheck"
    second = root / "v2.bcheck"
    with server(V1, old) as api:
        key = api.post("projects", json={"name": "Version fixture"}).json()["_id"]
        path = f"projects/{key}"
        draft = {
            "nodes": [
                {
                    "id": "meter",
                    "label": "Meter",
                    "ports": [
                        {"id": "in", "kind": "power", "direction": "in", "max_v": 5}
                    ],
                }
            ],
            "connections": [],
            "expected_head": None,
        }
        rev = api.post(path + "/revisions", json=draft).json()
        endpoint = "revisions/" + rev["_id"]
        api.post(endpoint + "/validate").raise_for_status()
        api.post(endpoint + "/csv", json="t_s,x_m,y_m\n0,0,0\n1,3,4").raise_for_status()
        archive = api.get(path + "/export").json()
    cmd(V1, old, "backup", first)
    cmd(V2, root, "check", first)
    cmd(V2, root, "recover", first, dst)
    with server(V2, dst) as api:
        assert api.get(endpoint).json() == rev
        assert api.get("dashboard").json()["items"][0]["state"] == "Older engine"
        assert api.get(endpoint + "/trials").json()[0]["distance_m"] == 5
        assert (
            api.post(
                "import", json={**archive, "payload": archive["payload"] + " "}
            ).status_code
            == 422
        )
        assert len(api.get("projects").json()) == 1
        copy = api.post("import", json=archive).json()
        assert copy["_id"] != key
        draft["expected_head"] = rev["_id"]
        draft["nodes"][0]["ports"][0]["min_v"] = 3
        newer = api.post(path + "/revisions", json=draft).json()
        latest = "revisions/" + newer["_id"]
        run = api.post(latest + "/validate").json()
        assert run["engine"] == "1.2"
        api.post(
            latest + "/csv",
            json={
                "csv": "t_s,x_m,y_m\n0,0,0\n0.5,1,0",
                "provenance": {"method": "manual", "reference_m": 1, "span_px": 50},
            },
        ).raise_for_status()
        print(
            "V1 backup, project import, retained legacy run and new V2 revision passed"
        )
    cmd(V2, dst, "backup", second)
    cmd(V2, dst, "backup", second, reject=True)
    cmd(V2, dst, "check", second)
    cmd(V2, dst, "recover", second, dst, reject=True)
    raw = second.read_bytes()
    for i, broken in enumerate([raw[:-1], raw[:-1] + bytes([raw[-1] ^ 1]), b"bad"]):
        bad = root / f"bad{i}"
        bad.write_bytes(broken)
        cmd(V2, dst, "check", bad, reject=True)
        cmd(V2, dst, "recover", bad, root / "unexpected", reject=True)
        assert not (root / "unexpected").exists()
    restored = root / "restored"
    cmd(V2, dst, "recover", second, restored)
    cmd(V2, restored, "backup", root / "roundtrip")
    assert raw == (root / "roundtrip").read_bytes()
    with server(V2, restored) as api:
        assert api.get(latest).json() == newer
        assert api.get(latest + "/trials").json()[0]["provenance"]["span_px"] == 50
        assert api.get(endpoint).json() == rev
    with server(V1, old) as api:
        assert api.get(path).json()["head"] == rev["_id"]
        assert api.get(path + "/export").json() == archive
    print(
        "V2 byte-identical logical round trip, corruption rejection, restart, loopback shutdown and V1 rollback passed"
    )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="bc-rehearsal-") as tmp:
        main(Path(tmp))
