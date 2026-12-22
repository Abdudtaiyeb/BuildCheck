# Module 1 · Workspace preview

Based on V1 main 1b30158. The source UI changed in e23aa69. API contracts, calculations, database and the packaged release remain unchanged.

## Walk through the change

1. From Projects, create the example. The header names the storage mode. Save the draft as R1, then run checks. Read the voltage failure in Checks.
2. Return to Design. Select Supply in the diagram and change its output to 5 V in the inspector. Run checks stays disabled until the draft is saved. Save R2 and check again. The voltage rule now passes. Other rules have independent outcomes.
3. In History select R1 and run checks again. The original failure should return. Saving from history creates another revision. A stale write keeps the draft visible. Copy any pending changes before reloading.
4. Try disconnecting the wire. Use Connect ports with the keyboard or drag between compatible handles. Experiments keeps trial results separate from design checks.

## Where to learn from the source

- frontend/src/tokens.css and styles.css define the palette, spacing, focus, motion and responsive layout. Visuals.tsx supplies local vector graphics.
- main.tsx coordinates navigation, the loaded project list and saved revision identity. Search covers loaded pages. Load more for older projects.
- Editor.tsx handles cards, typed ports and the inspector. Findings.tsx groups the evidence visually with status text, symbols and a distribution bar.

## Verification

Top of Save / Run checks in CSS pixels from the roadmap baseline and the new browser test with the example open. Both actions now share a sticky row.

| Viewport | V1 | Preview |
| --- | --- | --- |
| 1366 × 768 | 1479 / 261 | 62 / 62 |
| 1024 × 768 | 1538 / 275 | 62 / 62 |
| 800 × 900 | 1913 / 2245 | 114 / 114 |
| 390 × 844 | 2015 / 2371 | 140 / 140 |

Build as described in README. Follow its browser fixture and script copy steps. Run the following from the repository with the existing local tools.

    TMPDIR="$PWD/.local/tmp" node .local/browser/check.mjs
    TMPDIR="$PWD/.local/tmp" node .local/browser/check.mjs --persistent
    .venv/bin/python -m pytest backend -q
    ./BuildCheck --smoke

Passed both workflows using temporary demo storage and Chrome with a separate temporary MongoDB data root. The four widths cover layout and scrolling. Full editing runs at desktop width, including keyboard and mouse wiring, simulated HTTP 409, revision checks, video, CSV, export/import and catalog insertion. All 24 backend tests passed. Native smoke covers window startup and authenticated API access only. All six guide hashes matched.

Reserve --release for a rebuilt package containing this UI. The existing V1 bundle needs its original test script from 1b30158.

## Next checkpoint

Verify inspector focus and invalid-port explanations with keyboard-only interaction. Then link findings to specific ports and compare revisions while keeping historical results readable. Manual accessibility review, native end-to-end editing and repackaging remain pending.

# Module 2 · Evidence and history

## Try it in demo mode

1. Save the example as R1 and run checks. The voltage evidence shows 9 V, a 5 V ceiling and a −4 V margin. Locate meter / in to focus the exact inspector row. The graph zoom takes 160 ms or skips animation with reduced motion.
2. Edit the supply to 5 V. Links to the checked snapshot are disabled while editing. Save R2 and open History. Compare against R1 to see voltage_v change from 9 to 5. Both columns use saved snapshots fetched with GET. Draft changes are excluded.
3. Select R1, open Checks and choose View last saved check. This reads the latest validation for R1 without creating another run. Older findings remain readable without inferred links. Running checks again uses the current engine.

## Contracts and limits

Engine 1.1 attaches rule_version (shared engine release), links identified by node and port IDs, and optional measurement data. Margin is limit minus actual for a complete ceiling check, with the existing current and budget comparison tolerance. Partial sums can give lower bounds, with no remaining margin claimed. Voltage, current, mass and budget support these readings. Other models retain narrative evidence. Missing endpoints produce no link to the absent port.

GET /api/revisions/{key}/latest-check returns the latest validation or null and excludes trial runs. This is a single-result shortcut. Comparison.tsx compares saved design fields and connection counts, including layout positions. It does not compare validation outcomes. api.ts owns loopback requests and tab session handling. Editor.tsx loads on project open.

## Measurements and coverage

Vite entry JavaScript fell from 444.50 to 248.41 kB (143.84 to 79.63 kB gzip estimate). Opening a project adds 199.79 kB of editor JavaScript. Overall JavaScript rose slightly. Browser checks verify the dashboard defers editor requests. No startup latency claim.

27 backend tests passed. Demo Chromium and isolated persistent Chrome passed the Module 1 suite plus occupied-input guidance, stale-link disabling after a simulated conflict, R1/R2 comparison, stored check retrieval, exact keyboard focus and simulated legacy response handling. Native demo and isolated persistent smoke checks verified startup and API access. Full native editing, manual accessibility review and release packaging remain pending.

Next, show unchecked and outdated revisions on project cards and compare validation outcomes with rule versions visible.

# Module 3 · Project summaries and outcome comparison

Dashboard.tsx calls GET /api/dashboard with q, domain, order, offset and limit. The existing project list remains available. The new route in backend/buildcheck/dashboard.py searches literal text, filters by domain and sorts by creation date or name with an ID tie-breaker. The default page size is 12 and the maximum is 50. Offset pages can shift during concurrent inserts. Use Refresh projects to reload the page.

The highest committed revision number determines the current snapshot even if a save stopped before advancing the project pointer. A later check on R1 changes the last-checked timestamp without replacing R2 evidence. Draft, unchecked, outdated, older engine, failures and checked states are distinct. Counts describe only the newest revision. A completed check can include unresolved assumptions.

Outcomes.tsx pairs rules by ordered endpoint IDs or known design-wide rules. Unidentified evidence remains separate. Engine differences trigger a warning. The comparison loads each side's latest saved check independently. Port links load the matching snapshot only after verifying its project and revision. Draft edits disable those links.

## Reproduce the measurements

Run `.venv/bin/python -m pytest -q backend/tests/test_live.py` with the project-local mongod available. The authenticated restart fixture monitors MongoDB commands for 12 projects. A list plus 12 latest-check calls used 25 find commands. The summary used one aggregate command. This comparison measures equivalent data retrieval through available endpoints. The previous dashboard did not display validation summaries.

The aggregation joins only the page and one extra project. Server work still grows with revision history and literal searches can scan project names. The demo uses three batched collection reads because mongomock lacks nested lookup pipelines. Repository and index setup now run once per app instance. No record migration or backup format change.

Vite entry JS increased from 248.41 to 252.18 kB (79.63 to 80.80 kB gzip estimate). Editor JS stayed at 199.79 kB. The production build and lint for changed Python files passed. All 30 backend tests passed including a 103-project pagination fixture. Both browser modes passed the 13-project flow, stale status, revision-specific jump and existing checks. Four widths covered workspace layout. Native demo and isolated persistent startup passed. All six guides matched.

Next, improve engineering assumptions and trial evidence, including calibration provenance and comparison eligibility. Full native editing and release packaging remain pending.

# Module 4 · Engineering and trial evidence

## Try the engineering checks

In Design, select the meter. Set its minimum operating voltage to 4 V and maximum to 5 V. A 3 V supply fails the minimum with a −1 V margin. At 5 V both limits pass. A blank floor gives Unknown. Open How to read the models in Checks to review DC, battery, INR cost and rolling assumptions.

For a synthetic signal bench, connect an I2C output to two I2C inputs on separate parts. Give both address 32 decimal. Engine 1.2 reports the conflict and links all three ports. Changing one to 33 removes the conflict. Matching protocol names require physical verification. The rule assumes one unsegmented bus per output. Multiplexers, electrical levels, bit rates and pull-up sizing are outside this model.

## Compare repeated measurements

Save the example trial with setup label bench. Change the final CSV row to 1,0,4 and measure again with the same label. Choose the first trial as baseline. The distance difference is −1 m. Append 3,12,8 and measure a third time. Only the first second of the three-second span counts. The two-second gap breaks the XY path and blocks comparison.

Charts.tsx uses equal XY scale and interval means, with no speed assigned across gaps. The sample table pages 25 rows. Trial.tsx captures video method and reference geometry. The CSV endpoint still accepts a JSON string. New clients can submit an object with csv and provenance. Old samples remain readable with no invented calibration. Archived setup labels are plaintext, so avoid personal information.

Comparison requires two distinct trials on the same revision with identical nonempty setup labels, method and calibration inputs, complete coverage, matching sample count and elapsed times within one microsecond. The label is a user assertion. It cannot establish equivalent physical conditions. Neither lens distortion nor timing uncertainty is corrected. Measurements and hardware validation remain separate.

## Verification and remaining work

The production build passed. Initial JS grew from 252.18 to 253.55 kB and the editor from 199.79 to 200.55 kB. The separate chart module is 4.83 kB (2.11 kB gzip estimate). The browser regression checks it stays unloaded before measuring a trial. No latency estimate was made.

All 35 backend tests passed, including a legacy archive without provenance, metadata round-trip and deterministic voltage and signal fixtures. Chromium demo and Chrome with isolated MongoDB passed the end-to-end workflow. The tests verified a 1 m manual measurement, incompatible-method refusal, a −1 m compatible distance change, 33.333% coverage, the Gap table cell and revision-specific keyboard focus. Both native startup modes passed using synthetic workspaces. Original guide hashes matched. Next comes a recovery and packaging rehearsal with fresh data. Physical tests and complete native editing remain pending.

# Module 5 · Release and recovery rehearsal

This section supersedes earlier preview paths. The packaged V2 candidate is dist/linux-v2/BuildCheck. Default data now lives below the XDG data root at BuildCheck-v2/BuildCheck. Earlier preview data may still be in the V1 location. Recovery always requires a new destination. README.md explains backup, import, selecting the recovered root and rollback.

The source and packaged native demo exercised create, save, check, exact port focus, CSV measurement, charts and history in WebKit. The packaged browser check restored 14 projects, 6 revisions, 12 runs and one catalog entry, then launched native persistent mode against the restored copy. The separate migration rehearsal preserved V1 records and compared V2 logical backups byte for byte after restore. Corrupt backups, altered project payloads and destination reuse were rejected.

37 backend tests, Ruff checks, Python formatting, frontend formatting, TypeScript and the production build passed. The V1 folder and six original guide hashes remained unchanged. Compass started with restricted UI flags and its disposable connection settings authenticated through PyMongo. Full native file and video workflows, human accessibility assessment, other platforms and physical acceptance remain pending. See RELEASE_CHECKLIST.md for release boundaries and dependency footprint. No merge or push was performed.
