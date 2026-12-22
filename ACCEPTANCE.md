# BuildCheck V2 • local Linux release rehearsal

Scope is the tested HP Linux x86-64 laptop. Check marks denote exercised paths.
Open boxes identify work outside this release. No physical hardware was tested.

## 00 • Architecture

- [x] Local React interface, authenticated FastAPI, independent calculations, source and packaged launchers.
- [x] Synthetic bench and ground rover flow. Save, reopen, revise, check and export.
- [ ] Independent field acceptance and other engineering profiles.

## 01 • Data

- [x] Private authenticated MongoDB, two revisions across restart, stale and interrupted save handling.
- [x] Immutable component versions and editable project snapshots.
- [x] Portable copies, checksum rejection and recovery to a fresh database. Packaged test restored 14 projects, 6 revisions, 12 runs and 1 component. Every document compared before restart.
- [ ] Encrypted or scheduled backup, raw input archive and recovery of damaged source databases.

## 02 • Validation

- [x] Port endpoint, direction, type and duplicate driver checks. Voltage bounds, signal labels, shared-output I²C address conflicts, combined current, capability, mass and INR limits with input evidence.
- [x] Per-check outcomes and counts. No global safety verdict.
- [ ] Physical signal verification and multiplexed buses, dependency cycles, exhaustive requirement coverage.

## 03 • Engineering

- [x] Battery phases with limits, reserve, losses and missing data. Partial budgets fail on known excess.
- [x] Ideal loaded speed, incline and total torque. 60 RPM and 0.05 m radius give about 0.3142 m/s.
- [ ] Dynamic drivetrain, traction, thermal and generation models. Physical validation is pending.

## 04 • Experiments

- [x] Synthetic CSV, gap handling, 5 m path, manual video scale, 1 m manual path, automatic single green marker and rejection of blank frames.
- [x] XY and speed plots, matched trial comparison, coverage, gap table and retained calibration scale.
- [ ] Physical rover footage, perspective correction and reference-path error metrics.

## 05 • Integration

- [x] Installed Chrome with isolated profile and persistent data. Refresh, session reentry, graph editing, checks, reports, catalog and import tested.
- [x] Native demo exercised creation, save, validation, exact port focus, trial measurement and history. Recovered persistent native startup reached the authenticated UI.
- [x] PyInstaller folder build with frontend, Python, local MongoDB and GTK launcher. No global installation.
- [ ] Cross-distribution installer, signed releases, native file dialog acceptance, PDF output and background jobs.

## Repeat verification from the source root

    .venv/bin/ruff check backend scripts
    .venv/bin/ruff format --check backend scripts
    ./BuildCheck --exercise
    dist/linux-v2/BuildCheck/BuildCheck --exercise
    .venv/bin/python scripts/rehearse.py
    .venv/bin/python -m pytest backend -q
    sh scripts/fixtures.sh
    cp scripts/browser-check.mjs .local/browser/check.mjs
    TMPDIR="$PWD/.local/tmp" node .local/browser/check.mjs
    TMPDIR="$PWD/.local/tmp" node .local/browser/check.mjs --release

The release check uses dist/linux-v2/BuildCheck, installed Chrome and a fresh
private XDG data root. It leaves synthetic recovery fixtures under the temporary
directory for inspection. The Python suite passed 37 tests including the optional
real MongoDB checks. TestClient emitted a deprecation warning about HTTPX.
Vite ignored a React Flow client directive during the successful client build.
These tests do not constitute electrical or mechanical certification.


## Cross-version acceptance

scripts/rehearse.py needs both packages. It creates a disposable V1 database, saves a revision, a check and a CSV trial, then validates an actual V1 backup and imports an actual V1 project. It checks the saved V1 evidence remains marked as older, adds V2-only fields and verifies the logical backup is byte-identical after recovery. Existing outputs and destinations, altered bytes, truncated input and malformed headers are rejected. V1 reopens the unchanged original fixture. Missing session and foreign-origin requests return 401 and 403 respectively. The test checks that the HTTP listener closes on shutdown.

Keyboard checks exercise project creation, save, validation, connection creation and exact inspector focus. Reduced motion disables inspector animation. Workspace layout checks cover 1366, 1024, 800 and 390 CSS pixels. Manual screen-reader review and native file-picker, export and video interaction remain open.
