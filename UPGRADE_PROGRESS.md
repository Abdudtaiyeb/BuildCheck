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
