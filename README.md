# BuildCheck

Linux learning prototype. Local-only. Keep Guide_doc and private data outside Git history.

## Foundation (guides 00 & 01)

From the root, create a project environment with `python -m venv .venv`, then run
`uv pip install --python .venv/bin/python -r backend/requirements.lock`.
Run `.venv/bin/python -m pytest backend`. Tests use isolated mongomock databases.

For persistent use, supply an authenticated loopback MongoDB on 27017 with a readWrite user scoped to buildcheck.
Provide BUILDCHECK_USER and BUILDCHECK_PASSWORD in the process environment privately.
Run `(cd backend && ../.venv/bin/python -m buildcheck)`. Keep the printed session private.
API requests require the X-Session header containing the fragment after #.

Follow tests/test_api.py under backend. main.py authenticates requests, models.py validates JSON,
repo.py inserts immutable snapshots then conditionally advances the project head.
A stale editor gets HTTP 409. A crash between insert and head update can strand a revision and
block further saves. Reconciliation, backup and restore, authenticated database restart testing
and catalog versioning are outstanding. Avoid storing critical data.

## Checks (guides 02–04)

engine.py checks port endpoints, direction, type, one driver per input, maximum
voltage and mass budget. Capability tags require physical verification. Rover rolling
resistance assumes level ground and constant coefficient (mass × 9.80665 × coefficient).
POST /api/revisions/{id}/validate analyzes the immutable revision. GET /api/runs/{id}
retrieves results. POST /api/revisions/{id}/csv accepts a JSON string with header
t_s,x_m,y_m up to 100000 characters. Gaps over one second are excluded. Only summary
metrics persist. No overall safety verdict, power balance, full dependency analysis,
calibrated video, trial comparison, artifact storage or background jobs yet.

## Desktop browser prototype (guide 05)

The interface is built on this laptop. From the project root run

    PYTHONPATH=backend .venv/bin/python -m buildcheck --demo

Open the full printed link. The token is cleared from the address bar and kept
in memory only. Reopen the original link after refreshing. Stop with Ctrl+C.
Demo data vanishes on exit. The authenticated persistent mode described above
requires your own running MongoDB. The test server never becomes your project database.

Try Create project → Save revision → Run checks. The example deliberately exceeds
a 5 V limit. Edit voltage_v to 5 in the synthetic example, save again and rerun.
Measure path should return 5 m. Switching projects discards unsaved edits.

frontend/src/main.tsx handles project selection (latest 100), JSON editing, checks
and CSV. frontend/src/styles.css styles the workspace. backend/buildcheck/__main__.py
serves frontend/dist and the API on one loopback origin. Rebuild on this laptop with

    cd frontend
    node ../.local/package/bin/npm-cli.js ci --ignore-scripts --no-audit --no-fund
    node ../.local/package/bin/npm-cli.js run build

On a fresh checkout use npm in place of node ../.local/package/bin/npm-cli.js.
Node 26 and npm 11 were used here. The local tools and builds are ignored.

## Verification and next work

tests/test_live.py under backend additionally runs if .local/mongod exists.
It uses a temporary authenticated server on a random loopback port, saves two
revisions, checks stale writes, restarts and rereads both head and original snapshot.
Tested with checksum-verified MongoDB Community 8.0.17 (Ubuntu 24.04 x86_64 archive).
This binary is for isolated testing. No system service was installed.
A local Playwright smoke test exercised the built demo, voltage failure and 5 m path.

Next implement interrupted-save recovery with a test that stops after snapshot
insertion and before the head update. Then add a revision browser and a typed
graph editor. Native shell, packaged distribution, reports and release hardening
remain open. This is an educational prototype. Do not rely on it for safety decisions.
