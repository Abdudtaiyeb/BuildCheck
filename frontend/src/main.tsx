import { Trial, Trace } from "./Trial";
import { Editor } from "./Editor";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
// Keep authentication scoped to this tab and loopback origin across refreshes.
const key = "buildcheck-session";
let session = location.hash.slice(1);
try {
  if (session) sessionStorage.setItem(key, session);
  else session = sessionStorage.getItem(key) ?? "";
} catch {
  /* Storage may be disabled. The original fragment still works. */
}
window.addEventListener("hashchange", () => {
  // Navigating to the same launch link changes only the fragment.
  if (location.hash.length > 1) location.reload();
});
history.replaceState(null, "", "/");
async function request(path: string, data?: unknown) {
  const r = await fetch("/api/" + path, {
    headers: { "X-Session": session, "Content-Type": "application/json" },
    method: data === undefined ? "GET" : "POST",
    body: JSON.stringify(data),
  });
  const value = await r.json();
  if (r.status === 401)
    throw Error(
      "Session expired. Open the complete current terminal link, including # and the text after it.",
    );
  if (!r.ok)
    throw Error(
      Array.isArray(value.detail)
        ? value.detail.map((e: any) => e.loc.join(".") + " " + e.msg).join("; ")
        : value.detail,
    );
  return value;
}
type Project = {
  _id: string;
  name: string;
  head: string | null;
  domain: string;
};
const example = {
  nodes: [
    {
      id: "pack",
      label: "Supply",
      mass_kg: 0.8,
      ports: [
        {
          id: "out",
          kind: "power",
          direction: "out",
          voltage_v: 9,
          current_a: 1,
        },
      ],
    },
    {
      id: "meter",
      label: "Meter",
      mass_kg: 0.2,
      ports: [
        { id: "in", kind: "power", direction: "in", max_v: 5, current_a: 0.2 },
      ],
    },
  ],
  connections: [
    {
      source: { node: "pack", port: "out" },
      target: { node: "meter", port: "in" },
    },
  ],
  mass_limit_kg: 2,
  rolling_coefficient: 0.03,
};
function App() {
  const [projects, list] = useState<Project[]>([]);
  const [project, select] = useState<Project>();
  const [name, rename] = useState("Bench rover");
  const [domain, setDomain] = useState("rover");
  const [design, edit] = useState("");
  const [active, view] = useState<string | null>(null);
  const [versions, setVersions] = useState<
    { _id: string; number: number; created_at: string }[]
  >([]);
  const [dirty, mark] = useState(false);
  const discard = () => !dirty || confirm("Discard unsaved changes?");
  const [csv, setCsv] = useState("t_s,x_m,y_m\n0,0,0\n1,3,4");
  const [result, show] = useState<any>();
  const [previous, compare] = useState<any>();
  const [trials, setTrials] = useState<any[]>([]);
  useEffect(() => {
    compare(null);
  }, [active]);
  useEffect(() => {
    setTrials([]);
    if (!active) return;
    let live = true;
    request("revisions/" + active + "/trials")
      .then((rows) => {
        if (live) setTrials(rows);
      })
      .catch((e) => warn(String(e)));
    return () => {
      live = false;
    };
  }, [active, result?.samples ? result._id : null]);

  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const [mode, setMode] = useState("Connecting");
  async function act(fn: () => Promise<void>) {
    lock(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(String(e));
    } finally {
      lock(false);
    }
  }
  async function refresh() {
    list(await request("projects?limit=100"));
  }
  useEffect(() => {
    act(async () => {
      if (!session)
        throw Error(
          "Open the complete terminal link, including # and the text after it. Leave the terminal running.",
        );
      setMode((await request("health")).mode);
      await refresh();
    });
  }, []);
  async function open(p: Project) {
    const latest: Project = await request("projects/" + p._id);
    const rev = latest.head ? await request("revisions/" + latest.head) : null;
    setVersions(await request("projects/" + p._id + "/revisions"));
    view(latest.head);
    mark(false);
    select(latest);
    edit(JSON.stringify(rev?.design ?? example, null, 2));
    show(null);
  }
  async function download() {
    if (!project || !result) return;
    const report = await request(
      "projects/" + project._id + "/reports/" + result._id,
    );
    saveFile(report, "buildcheck-" + result._id + ".json");
  }
  function saveFile(report: unknown, name: string) {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async function save() {
    if (!project) return;
    const rev = await request("projects/" + project._id + "/revisions", {
      ...JSON.parse(design),
      expected_head: project.head,
    });
    await open(project);
    show(null);
    await refresh();
  }
  return (
    <>
      <header>
        <strong>▣　BuildCheck</strong>
        <span>{mode}</span>
      </header>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        <aside>
          <small>WORKSPACE</small>
          <h2>Projects</h2>
          <input
            aria-label="Name"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <select
            aria-label="Domain"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
          >
            <option value="rover">Ground rover</option>
            <option value="generic">Generic</option>
          </select>
          <button
            onClick={() =>
              act(async () => {
                if (!discard()) return;
                await open(await request("projects", { name, domain }));
                await refresh();
              })
            }
          >
            + Create project
          </button>
          <details>
            <summary>Import project copy</summary>
            <p>
              Choose a BuildCheck project file. Existing projects stay
              unchanged.
            </p>
            <input
              aria-label="Import project file"
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file || !discard()) return;
                act(async () => {
                  if (file.size > 26 * 1024 * 1024)
                    throw Error("File exceeds 26 MiB");
                  const data = JSON.parse(await file.text());
                  if (
                    typeof data?.payload !== "string" ||
                    typeof data?.sha256 !== "string"
                  )
                    throw Error("Choose a project export, not a run report.");
                  await open(await request("import", data));
                  await refresh();
                });
              }}
            />
          </details>
          <hr />
          {projects.map((p) => (
            <button
              className="link"
              key={p._id}
              onClick={() => discard() && act(() => open(p))}
            >
              {p.name} · {p._id.slice(0, 6)}
            </button>
          ))}
        </aside>
        {project ? (
          <>
            <section>
              <small>01　/　DESIGN　·　{project.domain}</small>
              <h2>{project.name}</h2>
              <label>
                Revision history
                <select
                  aria-label="Revision history"
                  value={active ?? ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (discard())
                      act(async () => {
                        const rev = await request("revisions/" + id);
                        view(id);
                        mark(false);
                        edit(JSON.stringify(rev.design));
                        show(null);
                      });
                  }}
                >
                  {!active && <option value="">Example draft</option>}
                  {versions.map((v) => (
                    <option key={v._id} value={v._id}>
                      Revision {v.number} ·{" "}
                      {new Date(v.created_at).toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
              {versions.length % 50 === 0 && versions.length > 0 && (
                <button
                  onClick={() =>
                    act(async () => {
                      const more = await request(
                        "projects/" +
                          project._id +
                          "/revisions?before=" +
                          versions.at(-1)!.number,
                      );
                      if (!more.length) warn("Beginning of history");
                      else setVersions([...versions, ...more]);
                    })
                  }
                >
                  Older revisions
                </button>
              )}
              {active !== project.head && (
                <article>
                  Viewing history. Saving creates a new revision from this
                  snapshot.
                </article>
              )}
              {dirty && <small>UNSAVED CHANGES</small>}
              <Editor
                request={request}
                key={project._id + active}
                value={design}
                change={(s) => {
                  mark(true);
                  edit(s);
                }}
                rover={project.domain === "rover"}
              />
              <button onClick={() => act(save)}>Save revision</button>
              <button
                disabled={!project.head || dirty}
                className="link"
                onClick={() =>
                  act(async () =>
                    saveFile(
                      await request("projects/" + project._id + "/export"),
                      "project-" + project._id + ".json",
                    ),
                  )
                }
              >
                Export saved project
              </button>
              <small>
                All saved revisions and XY trials. Save edits before export.
              </small>
            </section>
            <section>
              <small>02　/　EVIDENCE</small>
              <h2>Saved revision</h2>
              <p>
                {active?.slice(0, 8) ?? "No revision yet"} · unsaved edits
                excluded
              </p>
              <button
                disabled={!active}
                onClick={() =>
                  act(async () =>
                    show(
                      await request("revisions/" + active + "/validate", {}),
                    ),
                  )
                }
              >
                Run checks
              </button>
              {result && (
                <button className="link" onClick={() => act(download)}>
                  Download {result.samples ? "trial" : "validation"} report
                </button>
              )}
              {result?.counts && (
                <div className="summary">
                  <strong>
                    {result.counts.FAIL
                      ? "Review failed checks"
                      : "Review remaining assumptions"}
                  </strong>
                  <p>
                    {result.counts.FAIL} failed · {result.counts.UNKNOWN}{" "}
                    unknown · {result.counts.CONDITIONAL} conditional ·{" "}
                    {result.counts.TEST_REQUIRED} need tests ·{" "}
                    {result.counts.PASS} passed
                  </p>
                  <small>
                    Each pass covers only its stated check. A voltage ceiling
                    does not guarantee operation. Verify real loads and wiring.
                  </small>
                </div>
              )}
              {result?.findings?.map((f: any, i: number) => (
                <article key={i} data-status={f.status}>
                  <strong>
                    {f.status} · {f.rule}
                  </strong>
                  <br />
                  {f.evidence}
                </article>
              ))}
              {result?.metrics && (
                <dl>
                  {Object.entries(result.metrics).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key.replaceAll("_", " ")}</dt>
                      <dd>
                        {value === null
                          ? "Unknown"
                          : Array.isArray(value)
                            ? value
                                .map((x) => Number(x.toPrecision(5)))
                                .join(" → ")
                            : Number((value as number).toPrecision(5))}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              <hr />
              <small>03　/　TRIAL</small>
              <h2>XY samples</h2>
              <Trial key={project._id + active} load={setCsv} />
              <textarea
                aria-label="CSV"
                className="trial"
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
              />
              <button
                disabled={!active}
                onClick={() =>
                  act(async () =>
                    show(await request("revisions/" + active + "/csv", csv)),
                  )
                }
              >
                Measure path
              </button>
              {trials.length > 0 && (
                <label>
                  Recent trials · this revision
                  <select
                    aria-label="Compare trial"
                    value={previous?._id ?? ""}
                    onChange={(e) =>
                      compare(trials.find((t) => t._id === e.target.value))
                    }
                  >
                    <option value="">Choose a baseline</option>
                    {trials.map((t) => (
                      <option key={t._id} value={t._id}>
                        {new Date(t.created_at).toLocaleTimeString()} ·{" "}
                        {t.samples} samples · {t._id.slice(0, 5)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {previous && (
                <>
                  <p>
                    Baseline: {previous.distance_m ?? "unknown"} m · gaps{" "}
                    {previous.gap_s} s
                  </p>
                  <button
                    onClick={() =>
                      act(async () =>
                        show(await request("runs/" + previous._id)),
                      )
                    }
                  >
                    Open recorded trial
                  </button>
                  {result?.distance_m != null &&
                    previous.distance_m != null && (
                      <article>
                        Distance change:{" "}
                        {(result.distance_m - previous.distance_m).toFixed(3)}{" "}
                        m. Compare only equivalent trials with matching
                        coverage.
                      </article>
                    )}
                </>
              )}
              {result?.trace && <Trace rows={result.trace} />}
              {result?.samples && (
                <pre>
                  {JSON.stringify(
                    {
                      distance_m: result.distance_m,
                      mean_speed_m_s: result.mean_speed_m_s,
                      observed_s: result.observed_s,
                      gap_s: result.gap_s,
                    },
                    null,
                    2,
                  )}
                </pre>
              )}
            </section>
          </>
        ) : (
          <section>
            <small>LOCAL DESIGN LAB</small>
            <h1>Check a design</h1>
            <p>
              Create or reopen a project to edit components, check a saved
              revision and measure sample motion.
            </p>
          </section>
        )}
      </fieldset>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
