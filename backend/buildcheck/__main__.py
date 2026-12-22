import argparse
import os
import secrets
import signal
import socket
import subprocess
import threading
from contextlib import ExitStack
from pathlib import Path

import uvicorn
from fastapi.staticfiles import StaticFiles

from .main import create_app, local
from .storage import storage


def main():
    os.umask(0o077)

    def stop(*_):
        raise KeyboardInterrupt

    for event in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(event, stop)
    try:
        with ExitStack() as stack:
            launch(stack)
    except KeyboardInterrupt:
        pass


def launch(stack):
    parser = argparse.ArgumentParser()
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--demo", action="store_true")
    modes.add_argument("--persistent", action="store_true")
    parser.add_argument("--native", action="store_true")
    parser.add_argument("--smoke", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--exercise", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.exercise and (not args.demo or not args.native or args.smoke):
        parser.error("Interaction rehearsal is available only in a native demo.")
    token = secrets.token_urlsafe(32)
    if args.demo:
        import mongomock

        app = create_app(mongomock.MongoClient().demo, token, demo=True)
    elif args.persistent:
        app = create_app(stack.enter_context(storage()), token)
    else:
        if not all(os.getenv(k) for k in ("BUILDCHECK_USER", "BUILDCHECK_PASSWORD")):
            parser.error(
                "Set local database credentials or specify --demo for temporary storage."
            )
        app = local(token)
    root = Path(__file__).resolve().parents[2]
    dist = root / "frontend" / "dist"
    if dist.is_dir():
        app.mount("/", StaticFiles(directory=dist, html=True))
    elif args.native:
        parser.error("Build frontend/dist first")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        app.state.host = f"127.0.0.1:{port}"
        url = f"http://{app.state.host}/#{token}"
        server = uvicorn.Server(
            uvicorn.Config(app, host="127.0.0.1", port=port, access_log=False)
        )
        thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]})
        thread.start()
        try:
            while not server.started:
                thread.join(0.05)
                if not thread.is_alive():
                    raise SystemExit("Failed to start")
            if args.native:
                shell = root / ".local" / "buildcheck-window"
                env = {
                    k: v
                    for k, v in os.environ.items()
                    if not k.startswith("BUILDCHECK_")
                }
                subprocess.run(
                    [
                        shell,
                        *(
                            ["--smoke"]
                            if args.smoke
                            else ["--exercise"]
                            if args.exercise
                            else []
                        ),
                    ],
                    input=url + "\n",
                    text=True,
                    env=env,
                    check=True,
                )
            else:
                print(
                    f"Open {url}\nCopy the entire link including #. Keep this terminal open. Ctrl+C stops the server.",
                    flush=True,
                )
                while thread.is_alive():
                    thread.join(0.5)
        except KeyboardInterrupt:
            pass
        finally:
            server.should_exit = True
            thread.join()


if __name__ == "__main__":
    main()
