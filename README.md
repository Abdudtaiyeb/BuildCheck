# BuildCheck V2

BuildCheck is a local-first engineering design validation workbench for students and makers. Visually assemble a system, save a design revision, run explainable checks, and compare experimental data before physical prototyping.

**Features:** interactive component diagrams, typed connections, 12 engineering domains, 11 project types, 25 editable component presets, 10 synthetic project templates, deterministic validation, energy and budget estimates, CSV and calibrated video analysis, revision history, and local MongoDB storage.

## Technology and structure

| Directory | Purpose |
| --- | --- |
| `backend/buildcheck/` | Python, FastAPI, validation, persistence, templates and recovery |
| `backend/tests/` | Isolated automated tests |
| `frontend/` | React, TypeScript, React Flow, editor and experimental charts |
| `scripts/` | Synthetic examples, browser tests and local Linux packaging |

The frontend submits a saved design to the local API. The engine checks the declared specifications, returns evidence-linked findings, and stores each run against that revision. MongoDB persistence is optional: the temporary demo uses an in-memory database.

## Quick start (Linux)

You need Python 3.12+ and Node.js compatible with the Vite version in `frontend/package.json`. From the repository root:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.lock
(cd frontend && npm ci --ignore-scripts --no-audit --no-fund && npm run build)
./BuildCheck --browser
```

Open the complete loopback URL printed in the terminal. **Keep that link private** because it grants access to that local session. Press Ctrl+C to stop the server. Demo projects disappear on exit; export anything you want to keep.

## Try a design

1. Open **Projects → Engineering templates → Mini Conveyor Belt**.
2. Choose **Create editable copy**.
3. In **History**, select Revision 1 and run checks. The declared signal protocols do not match.
4. Select Revision 2 and run checks again. The protocol mismatch is resolved; physical verification is still required.
5. Open **Experiments**, select a recorded trial, then compare against the other synthetic trial.

For your own design, use **New project**, choose a project type and validation profile, add components in **Design → Inspector**, connect ports, enter verified specifications, save a revision and run checks. Each save appends a version; save before switching projects or refreshing. A stale concurrent save is rejected rather than overwriting another revision.

For reusable specifications, use the shared component catalog. For an independent copy of a saved project, export it and use **Import project copy**. Validation runs can be exported separately.

## Verify and generate sample data

```sh
.venv/bin/python -m pytest backend -q
PYTHONPATH=backend .venv/bin/python scripts/export_templates.py .local/template-kit
```

Choose a fresh output directory for the generator. It creates a guide and ZIP containing synthetic project copies and CSVs. No personal data is required. The reference Linux release passed 51 backend tests; tests requiring a compatible local MongoDB executable skip when it is absent. The frontend build also passed.

## Optional persistent and desktop modes

Install a compatible MongoDB Community server binary from the official distribution, verify its published checksum and place the executable at `.local/mongod`. The Python driver does not install the server. Start persistent mode:

```sh
./BuildCheck --persistent --browser
```

For the native Linux window, run `./BuildCheck` (demo) or `./BuildCheck --persistent`. The native launcher requires a C compiler, pkg-config, GTK 3 and WebKitGTK 4.1 development libraries.

The app manages authenticated local MongoDB storage and keeps its data outside Git. Use only one persistent launcher per workspace, keep private backups, and allow orderly shutdown. It is a local application; do not expose the server to the public internet.

For recovery, close persistent mode first. Use fresh paths and verify any backup before restoring to a separate workspace:

```sh
./BuildCheck backup "$HOME/buildcheck-example.bcheck"
./BuildCheck check "$HOME/buildcheck-example.bcheck"
./BuildCheck recover "$HOME/buildcheck-example.bcheck" "$HOME/buildcheck-recovered"
XDG_DATA_HOME="$HOME/buildcheck-recovered" ./BuildCheck --persistent --browser
```

Backups and project exports are private plaintext. Do not share them without inspecting their contents.

## Scope and limitations

- PASS means one declared constraint is met, not that a system is safe. FAIL, UNKNOWN, CONDITIONAL and TEST_REQUIRED distinguish violated constraints, absent evidence, assumptions and physical verification.
- Declared ratings, separate phase loads and supplied measurements determine results. The engine cannot prove all power paths, physical behavior or complete component compatibility. Missing inputs can obscure some limit violations.
- CSV/video calculations use bounded samples and simple planar calibration. Perspective distortion, startup effects and physical performance are not validated.
- All included examples are synthetic. Aircraft examples are stationary classroom models. No flight validation, hardware qualification or safety certification is provided.
- Interrupted imports may leave incomplete records; keep independent project exports and verify recovery separately. Unsaved drafts do not survive a refresh.

## Privacy

Only source code, dependency manifests, automated tests, documentation and reproducible tooling belong in this repository. Never commit personal project data, recordings, backups, local databases, passwords, API tokens, private keys or generated application packages.
