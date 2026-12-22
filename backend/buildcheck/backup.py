"""Offline logical backup of all BuildCheck collections. Restore only into a new root."""

import argparse
import hashlib
import json
import os
import tempfile
from pathlib import Path
from uuid import UUID

from bson import BSON

from .models import Design, Node, Project, Provenance
from .repo import Repo
from .storage import storage, workspace

TABLES = ("projects", "revisions", "runs", "components")
MAX = 128 * 1024 * 1024


def encode(data):
    return json.dumps(
        data, allow_nan=False, separators=(",", ":"), sort_keys=True
    ).encode()


def require(ok):
    if not ok:
        raise ValueError("Invalid backup structure, reference or checksum")


def verify(data):
    require(set(data) == set(TABLES))
    for rows in data.values():
        require(isinstance(rows, list))
        ids = set()
        for doc in rows:
            key = doc["_id"]
            require(
                str(UUID(key)) == key and key not in ids and doc["schema_version"] == 1
            )
            ids.add(key)
            require(len(BSON.encode(doc)) < 16 * 1024**2)
    heads = {}
    for doc in data["projects"]:
        Project(name=doc["name"], domain=doc["domain"])
        heads[doc["_id"]] = (0, None)
    revisions = set()
    for doc in sorted(data["revisions"], key=lambda r: r["number"]):
        key = doc["project_id"]
        n, parent = heads[key]
        require(doc["number"] == n + 1 and doc["parent"] == parent)
        Design(expected_head=parent, **doc["design"])
        heads[key] = (n + 1, doc["_id"])
        revisions.add(doc["_id"])
    for doc in data["projects"]:
        require(doc["head"] == heads[doc["_id"]][1])
    for run in data["runs"]:
        require(
            run["revision_id"] in revisions and ("samples" in run or "findings" in run)
        )
        if run.get("provenance") is not None:
            Provenance.model_validate(run["provenance"])
        if "trace" in run:
            trace = run["trace"]
            require(
                isinstance(trace, list)
                and len(trace) == run["samples"]
                and len(trace) >= 2
            )
            last = -1
            for row in trace:
                require(
                    isinstance(row, list)
                    and len(row) == 3
                    and all(type(v) in (float, int) and abs(v) <= 1e9 for v in row)
                )
                require(row[0] >= 0 and row[0] > last)
                last = row[0]
    versions = set()
    for component in data["components"]:
        Node.model_validate(component["part"])
        pair = (component["key"], component["version"])
        require(pair not in versions and pair[1] > 0)
        versions.add(pair)
    return {k: len(rows) for k, rows in data.items()}


def snapshot(db):
    require(set(db.list_collection_names()) <= set(TABLES))
    size = 0
    data = {}
    for table in TABLES:
        data[table] = []
        for doc in db[table].find().sort("_id", 1):
            size += len(encode(doc))
            require(size <= MAX)
            data[table].append(doc)
    verify(data)
    return data


def backup(db, path):
    data = snapshot(db)
    body = encode(data)
    require(len(body) <= MAX)
    # Link a complete, fsynced private file. Existing names are never replaced.
    with tempfile.NamedTemporaryFile(dir=path.parent) as f:
        f.write(
            b"BuildCheck-1 " + hashlib.sha256(body).hexdigest().encode() + b"\n" + body
        )
        f.flush()
        os.fsync(f.fileno())
        os.link(f.name, path)
    return verify(data)


def read(path):
    with path.open("rb") as f:
        header = f.readline(96)
        body = f.read(MAX + 1)
    require(
        len(body) <= MAX
        and header
        == b"BuildCheck-1 " + hashlib.sha256(body).hexdigest().encode() + b"\n"
    )
    data = json.loads(body)
    verify(data)
    return data


def recover(data, destination):
    verify(data)
    destination.mkdir(mode=0o700, exist_ok=False)
    home = workspace(destination)
    home.parent.mkdir(mode=0o700)
    with storage(home) as db:
        require(not db.list_collection_names())
        Repo(db)
        for table, rows in data.items():
            if rows:
                db[table].insert_many(rows)
        require(encode(snapshot(db)) == encode(data))
    return verify(data)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["backup", "check", "recover"])
    parser.add_argument("file", type=Path)
    parser.add_argument("new_root", nargs="?", type=Path)
    args = parser.parse_args()
    if (args.action == "recover") != (args.new_root is not None):
        parser.error("Only recover requires a new data root")
    if args.action == "backup":
        if not (workspace() / "db").is_dir():
            parser.error(
                "No V2 workspace found. Choose the correct data root before making a backup."
            )
        with storage() as db:
            counts = backup(db, args.file)
    else:
        data = read(args.file)
        counts = (
            verify(data) if args.action == "check" else recover(data, args.new_root)
        )
    print("Verified records", counts)


def cli():
    try:
        main()
    except FileExistsError:
        raise SystemExit(
            "Choose a new output path. Existing data was not replaced."
        ) from None
    except (ValueError, TypeError, KeyError, OverflowError, RecursionError):
        raise SystemExit(
            "Invalid, oversized or inconsistent backup. Check the source and try a new destination."
        ) from None


if __name__ == "__main__":
    cli()
