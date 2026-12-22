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
A stale editor gets HTTP 409. The unique revision insert is the commit point. If a process stops before updating
the head, reopening or saving repairs that pointer using the matching parent and
next number. A timed-out save may have succeeded. Reopen before retrying.
Backup, restore and catalog versioning are outstanding. Avoid storing critical data.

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
a 5 V limit. Select Supply and change its output to 5 V, save again and rerun.
Measure path should return 5 m. Switching projects discards unsaved edits.

frontend/src/main.tsx handles project selection (latest 100), visual editing, checks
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

test_recovery.py injects an interruption and races eight saves. test_live.py also
recreates a lagging head on disk and verifies repair after restart. Revision history
is paged in groups of 50 using the exclusive before parameter.

## Visual editing and history

Editor.tsx uses React Flow. Add a component and add power, mechanical or signal
ports. Drag between the round handles from output to input. A single input
accepts one matching driver. The backend checks the saved snapshot again.
Removing a port or component removes its attached wires in the draft.
Drag cards to arrange them. Use the fit-view control to find off-screen parts.
Choose Revision history to inspect or run checks on a prior snapshot. Saving
always appends to the latest known head, even when editing an older snapshot.
Reopen after a conflict. No automatic merge or autosave is performed.
