# BuildCheck V2 · Local release checklist

**Candidate scope** — tested on the HP Linux x86-64 laptop using a separate V2 folder and disposable workspaces. This checklist covers local acceptance only. The branch awaits integrated safety review before publication.

## Five modules

| Module | Verified | Boundary |
| --- | --- | --- |
| 1 · Workspace | Dashboard, sticky saved-state actions, icons and text, four viewport widths, mouse and keyboard wiring, preserved draft after conflict | Keyboard automation covers key flows. No screen-reader certification |
| 2 · Evidence | Rule versions, structured margins, port focus, read-only design differences and legacy findings | Missing endpoint IDs stay unlinked |
| 3 · Project status | Search beyond 100 fixtures, sort, pagination, latest committed head and separate last check, outcome links | 12 projects used one aggregate versus 25 reads for equivalent summaries. History size still affects work |
| 4 · Models and measurements | Voltage bounds, protocol and basic I²C conflicts, battery phases, budget, steady rover estimates, scale provenance, gap-aware plots and comparison gates | No hardware measurements, transient models or perspective correction |
| 5 · Recovery and release | Separate default root, V1 backup and project import, V2 logical round trip, malformed file rejection, V1 rollback, packaged native demo and persistent browser | Linux folder only. Packaging for other systems, signing and full manual desktop review remain open |

## Before using real projects

- [x] Rehearse with synthetic data. The packaged browser restored 14 projects, 6 revisions, 12 runs and 1 catalog entry.
- [x] Verify read-only dry run and refusal to reuse recovery directories or overwrite backup files.
- [x] Confirm missing sessions and foreign origins are refused, native demo exits and the local HTTP listener closes.
- [x] Launch the installed Compass helper with a temporary profile. Verify read-only, offline and disabled-shell flags and authenticate its generated settings through PyMongo against an empty synthetic collection. No Compass document browsing was automated.
- [ ] Operator task before migrating real data — close V1, make a private backup, recover to a new root and manually verify expected records. Follow README.md. Keep the original and the last known-good backup.
- [ ] Before distribution — review dependencies, licenses, notices, platform compatibility and signing. No external release has been made.

## Resource and security review

The packaged folder is about 250 MiB on disk. MongoDB 8.0.17 contributes 220.14 MB in file bytes, the bundled internal runtime directory 29.49 MB and frontend assets about 0.49 MB. Measured with du -sh and du -sb on the build laptop. The runtime executable is separate. Vite reported 253.55 kB entry JS, 200.55 kB editor JS and 4.83 kB chart JS before gzip. No memory or startup-time improvement is claimed.

Build environment used Python 3.14.10, PyInstaller 6.22.3 and Node 26.13.1. Native execution used host GTK 3.24.52 and WebKitGTK 2.54.3. Build pins are in backend/requirements.lock, scripts/freezer.lock and frontend/package-lock.json. MongoDB is checksum-gated at packaging. Build tooling and test fixtures are outside the application folder. Keep the runtime, hidden directories and notices together.

The API binds to loopback on a dynamic port. The managed server uses authentication and a private local socket. No service starts at login. Close the window or stop the browser launcher with Ctrl+C. Avoid forced kills. Generated accounts remain local. A read-only Compass UI still uses the application account. Archives contain plaintext records. The checksum detects damage but does not authenticate the sender. No online vulnerability scan or third-party distribution review was performed.

See ACCEPTANCE.md for repeatable checks and UPGRADE_PROGRESS.md for measurements and limitations.
