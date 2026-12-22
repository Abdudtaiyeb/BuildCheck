# BuildCheck

V1 educational release for Linux x86-64. Local-only. Keep Guide_doc and private data outside Git history.

## Workspace redesign preview

The source launcher on this branch uses the [new workspace](UPGRADE_PROGRESS.md) after the frontend build. The packaged V1 folder still has the original interface. To try the redesign without opening your saved workspace, run `./BuildCheck --browser` from the repository after building. Demo projects disappear on exit.

For the feature preview, use demo mode or a separate data root. V2 reads V1 records. A V1 binary can reject designs or archives containing new V2 fields. Keep the original workspace separate.

    preview=$(mktemp -d) && XDG_DATA_HOME="$preview" ./BuildCheck --persistent --browser

Keep that temporary directory for the test session only. Use the same XDG_DATA_HOME on restart to reopen the same preview database.

## Quick start on this laptop

The commands below use the source launcher. To use the self-contained application
folder instead, change to ~/Projects/Buildcheck/dist/linux-v1/BuildCheck and
run the same ./BuildCheck commands there. Both use the same persistent data
location. Only one persistent session can run at once. Keep all folder files together.
See ACCEPTANCE.md for the tested scope and remaining limitations.

    cd ~/Projects/Buildcheck
    ./BuildCheck --persistent --browser

Open the complete private terminal link in Chrome. Leave the terminal open.
Use Ctrl+C to close the API and its own database. For the native window use
`./BuildCheck --persistent` and close the window to stop. Native mode builds
scripts/window.c locally with GTK 3 and WebKitGTK 4.1 on first use.

For a temporary example use `./BuildCheck --browser` or `./BuildCheck`.
Demo sessions discard all changes on exit and never connect to the real database.

storage.py starts .local/mongod with authentication, a dynamic loopback port
and a private Unix socket. One persistent launcher holds an exclusive lock.
The persistent workspace is $XDG_DATA_HOME/BuildCheck (normally
~/.local/share/BuildCheck), outside Git. Protect the entire directory including
accounts.json (owner-only generated credentials) and db/. Do not delete either.
The setup account provisions the app account, which has readWrite on buildcheck.
File permissions do not encrypt the disk. The app stops only its own child.
A forced kill can leave the database running. Inspect the private mongod.log
before recovery. Never terminate unrelated servers or remove MongoDB lock files.

## Foundation (guides 00 & 01)

From the root, create a project environment with `python -m venv .venv`, then run
`uv pip install --python .venv/bin/python -r backend/requirements.lock`.
Run `.venv/bin/python -m pytest backend`. Tests use isolated mongomock and temporary authenticated MongoDB databases.

For optional external-server mode only, supply an authenticated loopback MongoDB on 27017 with a readWrite user scoped to buildcheck.
Provide BUILDCHECK_USER and BUILDCHECK_PASSWORD in the process environment privately.
Run `(cd backend && ../.venv/bin/python -m buildcheck)`. Keep the printed session private.
API requests require the X-Session header containing the fragment after #.

Follow tests/test_api.py under backend. main.py authenticates requests, models.py validates JSON,
repo.py inserts immutable snapshots then conditionally advances the project head.
A stale editor gets HTTP 409. The unique revision insert is the commit point. If a process stops before updating
the head, reopening or saving repairs that pointer using the matching parent and
next number. A timed-out save may have succeeded. Reopen before retrying.
Use the recovery procedure below before important changes. Avoid storing critical data.

## Checks (guides 02–04)

engine.py checks port endpoints, direction, type, one driver per input, maximum
voltage and mass budget. Capability tags require physical verification. Rover rolling
resistance assumes level ground and constant coefficient (mass × 9.80665 × coefficient).
POST /api/revisions/{id}/validate analyzes the immutable revision. GET /api/runs/{id}
retrieves results. POST /api/revisions/{id}/csv accepts a JSON string with header
t_s,x_m,y_m up to 100000 characters. Gaps over one second are excluded. Measured coordinates and summary metrics persist. No overall safety verdict, network load flow, full dependency analysis,
general object tracking, raw artifact storage or background jobs yet.

## Desktop browser prototype (guide 05)

The interface is built on this laptop. From the project root run

    PYTHONPATH=backend .venv/bin/python -m buildcheck --demo

Open the full printed link. The token is cleared from the address bar and kept
in tab-scoped sessionStorage so refresh works. Copy the entire private URL
including the # fragment. If storage is disabled or a tab was closed, paste the
original URL again. Keep the terminal open and stop with Ctrl+C. Each restart
gets a different URL. The browser command prints a link and waits for you to open it.
The server does not run as a background service. Refresh loses unsaved edits.
Demo data vanishes on exit. Managed persistent mode starts MongoDB automatically. The test server never becomes your project database.

Try Create project → Save revision → Run checks. The example deliberately exceeds
a 5 V limit. Select Supply and change its output to 5 V, save again and rerun.
Open Experiments and choose Measure path for the 5 m example. Use History to revisit the first revision. Save edits before leaving Design for another project.

My projects searches all names before pagination (12 per page). Filter by project type or sort by creation time or name. Refresh projects after changes in another window. Outdated means an earlier revision has a check and the newest one is unchecked. Checked may include unknown or conditional findings. Review counts before drawing conclusions.

In History, choose a comparison revision. Open Evidence to read the reason or select a revision and port button to inspect its saved design. Save pending edits before following links.

frontend/src/Dashboard.tsx handles selection. frontend/src/main.tsx coordinates visual editing, checks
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
This local binary supports managed persistence as well as isolated tests. No system service was installed.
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

## Experiments (guide 04)

Save a revision, then import a CSV or use Measure from video. For a stationary
overhead clip, enter a measured reference length, click its two endpoints at
least 10 pixels apart, then click the observed marker. Seek forward in seconds
and click again. Use video samples transfers the points into the CSV box.
Measure path saves those coordinates and plots them at equal XY scale. The first
reference point is the origin, right is +X and up is +Y. Coordinates assume
a flat plane parallel to the image. Perspective and lens distortion are not
corrected. Browser timestamps are approximate. The clip stays in the browser.
The preview stores coordinates, metrics, method, optional setup label and video reference length and pixel span. Raw footage and filenames stay out of the database. Editing sample text resets its source to CSV.
Changing revisions resets the video picker. Check the CSV before submitting.

CSV import accepts up to 100 KB. Video accepts browser-decodable WebM or MP4
up to 100 MB and 500 manual samples. Mean speed uses only observed intervals.
Pick a baseline among the latest 20 trials on the selected revision to see
distance change and dashed reference speed. Enter the same setup label for repeated runs under matching conditions. The preview requires matching method, reference scale inputs, timing and full coverage. Missing provenance blocks comparison. Open Sample data to read the measured positions and interval speeds.
No physical rover was measured. Synthetic tests cover a 5 m CSV and a 1 m
manual video example.

## Verification on this laptop

Run the Python suite from the project root as above. After building the frontend,
run the local browser check from the root.

    sh scripts/fixtures.sh
    cp scripts/browser-check.mjs .local/browser/check.mjs
    TMPDIR="$PWD/.local/tmp" node .local/browser/check.mjs

This uses the ignored local installation of playwright-core and
@sparticuz/chromium and synthetic fixtures generated by scripts/fixtures.sh.

The script starts the demo server and stops it after testing. No real user projects
are involved. It requires the local tools above, which are outside Git.

## Remaining release work

See ACCEPTANCE.md for exercised paths and deferred items. No physical trials have been performed.

## Evidence export

After checking a snapshot or measuring a path, download the current JSON report.
It contains the saved revision, run ID, timestamps, metrics, findings or measured
coordinates, and limitations. The server checks project ownership. Review project
names and measured data before sharing. The report excludes unsaved edits and raw video.

## Phase energy model

Open Battery and power phases and add a battery. Enter stored-energy limits,
efficiencies as fractions, and total load and delivered generation for each phase.
Save and run checks. energy.py integrates constant watts × seconds / 3600 in order.
A shortage draws through discharge losses down to reserve. Surplus is limited
by storage room, charge power and losses. Missing inputs are UNKNOWN. Inadequate
power or energy is FAIL. Sufficient averages are CONDITIONAL. This is independent
of the wiring graph. Peak transients, battery chemistry, temperature and aging
are outside the model. Loads and generation are supplied by the user.

## Automatic tracking after manual calibration

In Measure from video, load a short overhead recording of a single bright green
marker on a plain contrasting surface. Set the scale manually with two known marks.
Before clicking any trajectory points, choose Track green marker. The local browser
samples at 0.2 s intervals for up to 30 s (maximum 2,073,600 pixels per frame).
Review the dots before transferring them with Use video samples and Measure path.
Missing, edge-clipped, poorly shaped and inconsistent detections reject the whole
trace. The checks are heuristic. Similar objects can merge, fast motion can be
missed, and seek times can differ from actual frame times. No physical validation.
Run sh scripts/fixtures.sh to create all three synthetic browser test clips.
Each launch now reserves a free loopback port, so another session can stay open.

## Portable projects

Save edits first. Export saved project downloads the full design history through
the current head, including measured XY samples. Import project copy checks a
SHA-256 checksum and validates each design and trial before creating a separate
project. The checksum catches accidental edits and cannot establish authorship.
Use trusted files. Project exports are plaintext. Store copies privately.

New IDs and timestamps are assigned. Trial metrics are recomputed. Re-run checks
to get current findings. Previous validation reports, original videos,
credentials and unsaved changes are excluded. Export per-run reports separately.
V2 exports preserve trial scale and source when available. Legacy trials without samples cannot be exported. Maximum 500 revisions, 500
trials per revision, 2,000 trials overall, 12 MiB payload plus record limits.
Avoid simultaneous writes while exporting. Interrupted import can leave unlinked
records. Existing projects stay unchanged. This is project transfer only. Full
database backup and disaster recovery remain outside this tool.

## Reading the checks

Choose a template beside Add component or start blank. Templates supply generic
ports only. Use component datasheets for limits. Enter a power output rating in
amperes and each input demand in amperes. The engine sums loads sharing an
output. A known overload fails even if another demand is missing. Otherwise
missing values stay unknown. The model assumes simultaneous steady demands.
It cannot infer current through a converter or check startup surges.

Each PASS covers only one check. FAIL identifies a violated constraint. UNKNOWN
requires more inputs. CONDITIONAL uses model assumptions. TEST_REQUIRED means
a declared capability still needs evidence. No combined safety rating is issued.

## Guide implementation map

| Guide | Implemented | Still open |
| --- | --- | --- |
| 00 | Local launcher, FastAPI services, React editor, synthetic workflow | Full release acceptance |
| 01 | Authenticated managed MongoDB, snapshots, conflict repair, catalog, portable copies and verified offline recovery | Encrypted backups and damaged-source repair |
| 02 | Typed wiring, current, voltage ceiling, mass, capability evidence and status counts | Protocol compatibility, resource and dependency graphs |
| 03 | Constant-power phases, battery reserve and limits, INR budget and uphill motion estimates | Complete drivetrain and generation models |
| 04 | CSV, calibrated manual samples, single green marker, gaps, XY plots and distance comparison | Perspective correction, retained calibration, reference error analysis and physical trials |
| 05 | Linux folder release, GTK launcher and browser, JSON evidence and portable project import | Standalone installer, formatted reports, broader native workflow testing |

Tests cover managed database access restrictions, competing launchers, two
saved revisions across browser server restarts, and corrupt imports. The
installed Chrome workflow was also checked with an isolated managed database.
The native smoke test checks app and API readiness. Hardware trials remain pending.

## Full workspace recovery

Close the persistent launcher first. From this project directory use new filenames
and a new directory for every recovery. Keep the original workspace.

    ./BuildCheck backup "$HOME/bench-v1.bcheck"
    ./BuildCheck check "$HOME/bench-v1.bcheck"
    ./BuildCheck recover "$HOME/bench-v1.bcheck" "$HOME/bench-recovery"
    XDG_DATA_HOME="$HOME/bench-recovery" ./BuildCheck --persistent --browser

Check is a read-only dry run. Recovery refuses an existing destination. It creates
fresh private accounts, inserts the original projects, revisions, catalog and all
run records including trial samples, then compares every restored document. The
normal launcher still points at the original workspace. A failed recovery may
leave an incomplete new directory. Never launch it if verification failed.

This 128 MiB logical backup contains private plaintext. Keep a second copy on
protected storage. SHA-256 detects damage only. Restore files you trust.
No passwords, service logs, local videos, uncommitted drafts or system collections
are included. Broken revision chains, orphan records and unexpected collections
stop the backup. Open affected projects to reconcile interrupted head updates first.

## Local catalog

Select a component, open Shared component catalog and save a version.
Exact component names identify series. Saving again adds a new immutable version.
Insert catalog copy starts an editable node with its source name and version.
Project revisions retain the actual fields. Later changes cannot alter old designs.
This is a single-workspace catalog. Project transfer preserves the embedded fields
and source label. Full recovery also restores the shared catalog.

## Bench budgets and ground rover

Each node represents one part. Enter INR item costs including taxes and delivery,
plus the price date or source. An incomplete bill stays unknown unless the known
subtotal already exceeds budget. Source notes are user assertions.
Open Design requirements for wheel radius, loaded wheel speed, incline and
rolling coefficient. Speed is 2π × radius × RPM / 60. Total wheel torque is
radius × mass × gravity × (rolling coefficient × cos θ + sin θ).
Blank incline assumes level ground. These conditional estimates exclude slip,
acceleration and drivetrain losses. They cannot establish actual climbing ability.


## Rebuild the local application folder

From the source root with the pinned Python dependencies and frontend production
build described above, plus the checksum-verified MongoDB archive and binary
in .local, use the project-only build tool directory.

    uv pip install --python .venv/bin/python --target .local/freezer -r scripts/freezer.lock
    sh scripts/release.sh dist/linux-v1-rebuild

Choose an unused destination. The script checks the server binary, freezes
Python, bundles frontend/dist, copies MongoDB and its notices, and compiles
the GTK shell. Use the executable BuildCheck inside the resulting BuildCheck
folder. Building needs a C compiler, pkg-config and WebKitGTK 4.1 development
files. The executable needs compatible Linux host libraries. Native mode needs
GTK 3 and WebKitGTK 4.1. The folder is for local use on this laptop. It is
neither a cross-platform installer nor a byte-identical build guarantee.
No user database or credentials are packaged.
