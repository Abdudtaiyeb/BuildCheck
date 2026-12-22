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
