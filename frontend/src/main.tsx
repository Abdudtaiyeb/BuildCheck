import { Icon, Rover } from "./Visuals";
import { Findings, Metrics, type Run } from "./Findings";
const areas = ["Design", "Checks", "Experiments", "History"] as const;
type Area = (typeof areas)[number];
import { Trial } from "./Trial";
import type { Source } from "./Charts";
const Charts = lazy(() =>
  import("./Charts").then((m) => ({ default: m.Charts })),
);

import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { request, hasSession } from "./api";
import { Comparison } from "./Comparison";
import type { Endpoint } from "./Findings";
import { lazy, Suspense } from "react";
const Editor = lazy(() =>
  import("./Editor").then((m) => ({ default: m.Editor })),
);
import { Templates } from "./Templates";
import { Dashboard, type Project } from "./Dashboard";
import { Classification, labelText, type Choices } from "./Classification";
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
  const [area, setArea] = useState<Area>("Design");
  const [run, setRun] = useState<Run | null>(null);
  const [checking, checkBusy] = useState(false);
  function go(next: Area) {
    setArea(next);
    window.scrollTo(0, 0);
  }
  const [focusPort, locate] = useState<Endpoint>();
  function clearResults() {
    locate(undefined);
    setRun(null);
    show(null);
    compare(null);
    labelSetup("");
    loadSamples("t_s,x_m,y_m\n0,0,0\n1,3,4");
  }
  const [project, select] = useState<Project>();
  const [name, rename] = useState("Bench rover");
  const [choices, setChoices] = useState<Choices>({
    disciplines: [],
    types: [],
  });
  const [labels, setLabels] = useState({
    domain: "rover",
    discipline: "Robotics",
    project_type: "general",
  });
  const [design, edit] = useState("");
  const [active, view] = useState<string | null>(null);
  const [versions, setVersions] = useState<
    { _id: string; number: number; created_at: string }[]
  >([]);
  const [dirty, mark] = useState(false);
  const discard = () => !dirty || confirm("Discard unsaved changes?");
  const [source, setSource] = useState<Source>({ method: "csv" });
  const [setup, labelSetup] = useState("");
  function loadSamples(data: string, origin: Source = { method: "csv" }) {
    setCsv(data);
    setSource(origin);
  }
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
  useEffect(() => {
    act(async () => {
      if (!hasSession)
        throw Error(
          "Open the complete terminal link, including # and the text after it. Leave the terminal running.",
        );
      setChoices(await request("project-options"));
      setMode((await request("health")).mode);
    });
  }, []);
  async function open(p: Project) {
    const latest: Project = await request("projects/" + p._id);
    const rev = latest.head ? await request("revisions/" + latest.head) : null;
    setVersions(await request("projects/" + p._id + "/revisions"));
    view(latest.head);
    mark(false);
    select(latest);
    const start =
      latest.project_type && latest.project_type !== "general"
        ? { nodes: [], connections: [] }
        : example;
    edit(JSON.stringify(rev?.design ?? start, null, 2));
    clearResults();
    go("Design");
    warn("");
  }
  async function download(result: { _id: string }) {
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
    // Check the revision acknowledged by this save, even if another editor advances the head.
    select({ ...project, head: rev._id });
    view(rev._id);
    mark(false);
    edit(JSON.stringify(rev.design));
    setVersions([rev, ...versions]);
    clearResults();
    go("Design");
  }

  const number = versions.find((v) => v._id === active)?.number;
  const revision = number ? "R" + number : "New draft";
  const older = !!project && active !== project.head;
  const pending = dirty || !active;
  async function validate() {
    if (!active || dirty) return;
    checkBusy(true);
    try {
      const r = await request("revisions/" + active + "/validate", {});
      if (r.revision_id !== active)
        throw Error("Unexpected revision. Please check again.");
      setRun(r);
      go("Checks");
    } finally {
      checkBusy(false);
    }
  }
  function home() {
    if (discard()) {
      select(undefined);
      view(null);
      setVersions([]);
      mark(false);
      clearResults();
      warn("");
      go("Design");
    }
  }
  return (
    <fieldset disabled={busy} aria-label="BuildCheck workspace">
      <div className="sticky">
        <header>
          <strong>
            <Icon name="logo" />
            BuildCheck
          </strong>
          <span>{mode}</span>
        </header>
        {project && (
          <>
            <div className="toolbar">
              <div className="identity">
                <button className="back" onClick={home}>
                  ‹ Projects
                </button>
                <h1 title={project.name}>{project.name}</h1>
              </div>
              <div className="state" role="status">
                <b>{revision}</b>
                {pending
                  ? "Unsaved · Save to check"
                  : older
                    ? "Viewing history"
                    : mode.includes("demo")
                      ? "Saved in demo"
                      : "Saved locally"}
              </div>
              <div className="actions">
                <button
                  className="save"
                  disabled={!pending && !older}
                  onClick={() => act(save)}
                >
                  <Icon name="save" />
                  {older ? "Save as new revision" : "Save revision"}
                </button>
                <button disabled={pending} onClick={() => act(validate)}>
                  <Icon name="checks" />
                  {checking ? "Checking…" : "Run checks"}
                </button>
              </div>
            </div>
            <nav aria-label="Project areas">
              {areas.map((a) => (
                <button
                  key={a}
                  aria-current={area === a ? "page" : undefined}
                  onClick={() => go(a)}
                >
                  <Icon
                    name={
                      a.toLowerCase() as
                        "design" | "checks" | "experiments" | "history"
                    }
                  />
                  {a}
                  {a === "Checks" && run?.counts.FAIL ? (
                    <b>{run.counts.FAIL}</b>
                  ) : null}
                </button>
              ))}
            </nav>
          </>
        )}
        {error && (
          <div className="alert" role="alert">
            {error} <button onClick={() => warn("")}>Dismiss</button>
          </div>
        )}
      </div>
      {!project ? (
        <main className="dashboard">
          <div className="hero">
            <div>
              <small>LOCAL ENGINEERING WORKSPACE</small>
              <h1>Projects</h1>
              <p>Map a design, check its limits and compare bench trials.</p>
            </div>
            <Rover />
          </div>
          <Templates
            create={(slug) =>
              act(async () => {
                if (!discard()) return;
                const archive = await request("templates/" + slug);
                await open(await request("import", archive));
              })
            }
          />
          <div className="homeGrid">
            <section>
              <small>START A DESIGN</small>
              <h2>New project</h2>
              <label>
                Project name
                <input
                  maxLength={80}
                  aria-label="Name"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <Classification
                options={choices}
                values={labels}
                change={(next) => {
                  const suggested = (id: string) =>
                    id === "general"
                      ? "Bench rover"
                      : choices.types.find((t) => t.id === id)?.label;
                  if (
                    next.project_type !== labels.project_type &&
                    name === suggested(labels.project_type)
                  )
                    rename(suggested(next.project_type) ?? name);
                  setLabels(next);
                }}
              />
              <p className="profileHint">
                {labels.project_type === "general"
                  ? "Starts with the editable voltage example."
                  : "Starts with an empty diagram. Use Engineering templates above for a filled example."}
              </p>
              <button
                disabled={!name.trim()}
                onClick={() =>
                  act(async () => {
                    if (!discard()) return;
                    await open(await request("projects", { name, ...labels }));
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
                        throw Error(
                          "Choose a project export, not a run report.",
                        );
                      await open(await request("import", data));
                    });
                  }}
                />
              </details>
            </section>
            {hasSession && (
              <Dashboard options={choices} open={(p) => act(() => open(p))} />
            )}
          </div>
        </main>
      ) : (
        <main className="workspace">
          <div hidden={area !== "Design"}>
            <Suspense fallback={<p role="status">Loading diagram…</p>}>
              <Editor
                focusPort={focusPort}
                key={project._id + active}
                request={request}
                value={design}
                change={(s) => {
                  locate(undefined);
                  mark(true);
                  edit(s);
                }}
                classification={labelText(project, choices)}
                rover={project.domain === "rover"}
              />{" "}
            </Suspense>
          </div>
          {area === "Checks" && (
            <section className="panel">
              {run ? (
                <>
                  <Findings
                    locate={(end) => {
                      if (dirty || run.revision_id !== active) return;
                      locate({ ...end });
                      go("Design");
                    }}
                    run={run}
                    revision={revision}
                    dirty={dirty}
                  />
                  <button onClick={() => act(() => download(run))}>
                    Download validation report
                  </button>
                </>
              ) : (
                <div className="empty">
                  <Icon name="checks" />
                  <h2>No checks in this session for {revision}</h2>
                  {active && !dirty && (
                    <button
                      onClick={() =>
                        act(async () => {
                          const stored = await request(
                            "revisions/" + active + "/latest-check",
                          );
                          if (!stored)
                            throw Error("No saved check yet. Use Run checks.");
                          if (stored.revision_id !== active)
                            throw Error(
                              "Unexpected revision. Please check again.",
                            );
                          setRun(stored);
                        })
                      }
                    >
                      View last saved check
                    </button>
                  )}
                  <p>
                    {pending
                      ? "Save the design to enable checks."
                      : "Choose Run checks to review this saved design."}
                  </p>
                </div>
              )}
            </section>
          )}
          <section hidden={area !== "Experiments"} className="panel">
            <small>EXPERIMENTS · {revision}</small>
            <h2>XY samples</h2>
            <p>
              {pending ? "Save your design first. " : ""}Use seconds and metres.
              Intervals over one second are gaps.
            </p>
            <div className="trialGrid">
              <div>
                <Trial key={project._id + active} load={loadSamples} />
                <label>
                  Setup label (optional)
                  <input
                    maxLength={80}
                    value={setup}
                    placeholder="Same course, surface and load"
                    onChange={(e) => labelSetup(e.target.value)}
                  />
                </label>
                <p>
                  Match setup labels only for equivalent trials. Editing
                  coordinates resets the source to CSV. Charts show saved data.
                </p>
                <textarea
                  aria-label="CSV"
                  className="trial"
                  value={csv}
                  onChange={(e) => loadSamples(e.target.value)}
                />
                <button
                  disabled={!active || dirty}
                  onClick={() =>
                    act(async () =>
                      show(
                        await request("revisions/" + active + "/csv", {
                          csv,
                          provenance: {
                            ...source,
                            setup: setup.trim() || null,
                          },
                        }),
                      ),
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
                      onChange={(e) => {
                        const id = e.target.value;
                        compare(null);
                        if (id)
                          act(async () => {
                            const base = await request("runs/" + id);
                            if (base.revision_id !== active)
                              throw Error("Baseline revision mismatch");
                            compare(base);
                          });
                      }}
                    >
                      <option value="">Choose a baseline</option>
                      {trials.map((t) => (
                        <option key={t._id} value={t._id}>
                          {new Date(t.created_at).toLocaleTimeString()} ·{" "}
                          {t.samples} samples ·{" "}
                          {t.distance_m == null
                            ? "unknown"
                            : Number(t.distance_m.toPrecision(5)) + " m"}{" "}
                          · {t._id.slice(0, 5)}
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
                  </>
                )}
              </div>
              <div>
                {result?.trace?.length > 1 && (
                  <Suspense fallback={<p>Loading charts…</p>}>
                    <Charts key={result._id} trial={result} base={previous} />
                  </Suspense>
                )}

                {result?.samples ? (
                  <>
                    <Metrics
                      values={{
                        distance_m: result.distance_m,
                        mean_speed_m_s: result.mean_speed_m_s,
                        observed_s: result.observed_s,
                        gap_s: result.gap_s,
                      }}
                    />
                    <button onClick={() => act(() => download(result))}>
                      Download trial report
                    </button>
                  </>
                ) : (
                  <p>
                    Measure a path to see its trace, distance and observed time
                    here.
                  </p>
                )}
              </div>
            </div>
          </section>
          {area === "History" && (
            <section className="panel">
              <h2>History &amp; exports</h2>
              {active && versions.length > 1 && (
                <Comparison
                  dirty={dirty}
                  jump={(saved, end) => {
                    if (dirty) return;
                    act(async () => {
                      const rev = await request(
                        "revisions/" + saved.revision_id,
                      );
                      if (
                        rev.project_id !== project._id ||
                        rev._id !== saved.revision_id
                      )
                        throw Error("Check belongs to another snapshot.");
                      view(rev._id);
                      edit(JSON.stringify(rev.design));
                      clearResults();
                      setRun(saved);
                      locate({ ...end });
                      go("Design");
                    });
                  }}
                  key={active}
                  active={active}
                  versions={versions}
                />
              )}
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
                        clearResults();
                        go("Design");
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
              <button
                className="link"
                disabled={!project.head || dirty}
                onClick={() =>
                  act(async () =>
                    saveFile(
                      await request(
                        "projects/" + project._id + "/export?legacy=true",
                      ),
                      "legacy-" + project._id + ".json",
                    ),
                  )
                }
              >
                Export for earlier V2
              </button>
              <small>
                Omits domain and project type labels. The validation profile is
                preserved.
              </small>
            </section>
          )}
        </main>
      )}
    </fieldset>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
