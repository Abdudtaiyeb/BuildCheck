import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
const session = location.hash.slice(1);
history.replaceState(null, "", "/");
async function request(path: string, data?: unknown) {
  const r = await fetch("/api/" + path, {
    headers: { "X-Session": session, "Content-Type": "application/json" },
    method: data === undefined ? "GET" : "POST",
    body: JSON.stringify(data),
  });
  const value = await r.json();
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
      ports: [{ id: "out", kind: "power", direction: "out", voltage_v: 9 }],
    },
    {
      id: "meter",
      label: "Meter",
      mass_kg: 0.2,
      ports: [{ id: "in", kind: "power", direction: "in", max_v: 5 }],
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
  const [csv, setCsv] = useState("t_s,x_m,y_m\n0,0,0\n1,3,4");
  const [result, show] = useState<any>();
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
        throw Error("Open the full session link printed at launch.");
      setMode((await request("health")).mode);
      await refresh();
    });
  }, []);
  async function open(p: Project) {
    const latest: Project = await request("projects/" + p._id);
    const rev = latest.head ? await request("revisions/" + latest.head) : null;
    select(latest);
    edit(JSON.stringify(rev?.design ?? example, null, 2));
    show(null);
  }
  async function save() {
    if (!project) return;
    const rev = await request("projects/" + project._id + "/revisions", {
      ...JSON.parse(design),
      expected_head: project.head,
    });
    select({ ...project, head: rev._id });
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
                await open(await request("projects", { name, domain }));
                await refresh();
              })
            }
          >
            + Create project
          </button>
          <hr />
          {projects.map((p) => (
            <button
              className="link"
              key={p._id}
              onClick={() => act(() => open(p))}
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
              <p>
                Edit the JSON snapshot. New projects start with a 9 V supply and
                a 5 V input. Save before checking.
              </p>
              <textarea
                aria-label="Design"
                value={design}
                onChange={(e) => edit(e.target.value)}
              />
              <button onClick={() => act(save)}>Save revision</button>
            </section>
            <section>
              <small>02　/　EVIDENCE</small>
              <h2>Saved revision</h2>
              <p>
                {project.head?.slice(0, 8) ?? "No revision yet"} · unsaved edits
                excluded
              </p>
              <button
                disabled={!project.head}
                onClick={() =>
                  act(async () =>
                    show(
                      await request(
                        "revisions/" + project.head + "/validate",
                        {},
                      ),
                    ),
                  )
                }
              >
                Run checks
              </button>
              {result?.findings?.map((f: any, i: number) => (
                <article key={i}>
                  <strong>
                    {f.status} · {f.rule}
                  </strong>
                  <br />
                  {f.evidence}
                </article>
              ))}
              {result?.metrics && (
                <pre>{JSON.stringify(result.metrics, null, 2)}</pre>
              )}
              <hr />
              <small>03　/　TRIAL</small>
              <h2>XY samples</h2>
              <textarea
                aria-label="CSV"
                className="trial"
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
              />
              <button
                disabled={!project.head}
                onClick={() =>
                  act(async () =>
                    show(
                      await request("revisions/" + project.head + "/csv", csv),
                    ),
                  )
                }
              >
                Measure path
              </button>
              {result?.samples && (
                <pre>
                  {JSON.stringify(
                    {
                      distance_m: result.distance_m,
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
