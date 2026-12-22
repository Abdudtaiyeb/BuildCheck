import argparse
import secrets
from pathlib import Path

import uvicorn
from fastapi.staticfiles import StaticFiles

from .main import create_app, local


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true")
    args = parser.parse_args()
    token = secrets.token_urlsafe(32)
    if args.demo:
        import mongomock

        app = create_app(mongomock.MongoClient().demo, token, demo=True)
    else:
        app = local(token)
    dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if dist.is_dir():
        app.mount("/", StaticFiles(directory=dist, html=True))
    print(f"Open http://127.0.0.1:8765/#{token}", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=8765, access_log=False)


if __name__ == "__main__":
    main()
