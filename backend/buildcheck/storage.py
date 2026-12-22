"""One private, authenticated MongoDB child per Linux workspace."""

import fcntl
import json
import os
import secrets
import socket
import subprocess
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import quote_plus

from pymongo import MongoClient
from pymongo.errors import OperationFailure

BINARY = Path(__file__).resolve().parents[2] / ".local" / "mongod"


def private(path):
    mode = path.lstat()
    if path.is_symlink() or mode.st_uid != os.getuid() or mode.st_mode & 0o077:
        raise SystemExit(
            "Expected private owner-only data and credentials. Check permissions."
        )


def credentials(home):
    path = home / "accounts.json"
    if not path.exists():
        if (home / "db").exists():
            raise SystemExit(
                "Missing database credentials. Restore the original files."
            )
        data = {name: secrets.token_urlsafe(40) for name in ("setup", "app")}
        with tempfile.NamedTemporaryFile(dir=home, mode="w", delete=False) as stream:
            json.dump(data, stream)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(stream.name, path)
    private(path)
    return json.loads(path.read_text())


def initialize(uri, keys):
    def client(**options):
        return MongoClient(
            uri, directConnection=True, serverSelectionTimeoutMS=4000, **options
        )

    app = client(username="app", password=keys["app"], authSource="buildcheck")
    try:
        app.buildcheck.command("ping")
        return app
    except OperationFailure as error:
        if error.code != 18:
            raise
    # Bootstrap once, or resume a first launch interrupted between account creations.
    with client() as raw:
        try:
            raw.admin.command(
                "createUser", "setup", pwd=keys["setup"], roles=["userAdminAnyDatabase"]
            )
        except OperationFailure as error:
            if error.code != 13:
                raise
    with client(username="setup", password=keys["setup"], authSource="admin") as setup:
        setup.buildcheck.command(
            "createUser", "app", pwd=keys["app"], roles=["readWrite"]
        )
    app.close()
    app = client(username="app", password=keys["app"], authSource="buildcheck")
    app.buildcheck.command("ping")
    return app


def workspace(data_root=None):
    root = data_root or Path(
        os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share"
    )
    return root / "BuildCheck-v2" / "BuildCheck"


@contextmanager
def storage(home=None):
    if not BINARY.is_file():
        raise SystemExit(
            "Missing .local/mongod. Use demo mode or install the verified local binary."
        )
    if home is None:
        home = workspace()
        home.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        private(home.parent)
    home.mkdir(mode=0o700, parents=True, exist_ok=True)
    private(home)
    with (home / "launcher.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit(
                "A persistent BuildCheck session is already running."
            ) from None
        keys = credentials(home)
        db = home / "db"
        db.mkdir(mode=0o700, exist_ok=True)
        private(db)
        with tempfile.TemporaryDirectory(prefix="buildcheck-") as directory:
            with socket.socket() as probe:
                probe.bind(("127.0.0.1", 0))
                port = probe.getsockname()[1]
            # Use our private socket even if another program wins the TCP port race.
            sock = Path(directory) / f"mongodb-{port}.sock"
            process = subprocess.Popen(
                [
                    str(BINARY),
                    "--auth",
                    "--bind_ip",
                    "127.0.0.1",
                    "--port",
                    str(port),
                    "--unixSocketPrefix",
                    directory,
                    "--dbpath",
                    str(db),
                    "--logpath",
                    str(home / "mongod.log"),
                    "--logappend",
                ],
                start_new_session=True,
                pass_fds=(lock.fileno(),),
            )
            try:
                deadline = time.monotonic() + 25
                while not sock.exists():
                    if process.poll() is not None or time.monotonic() > deadline:
                        raise SystemExit(
                            f"MongoDB startup failed. Inspect {home}/mongod.log"
                        )
                    time.sleep(0.05)
                with initialize("mongodb://" + quote_plus(str(sock)), keys) as client:
                    yield client.buildcheck
            finally:
                if process.poll() is None:
                    process.terminate()
                process.wait(timeout=40)
