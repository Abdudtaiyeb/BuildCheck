import { useEffect, useState } from "react";
import { request } from "./api";
import { Icon } from "./Visuals";
import { Classification, labelText, type Choices } from "./Classification";
import type { Run } from "./Findings";
export type Project = {
  _id: string;
  name: string;
  head: string | null;
  domain: string;
  discipline?: string;
  project_type?: string;
  created_at: string;
};
type Card = Project & {
  number: number | null;
  state: string;
  check: (Pick<Run, "engine" | "counts"> & { created_at: string }) | null;
  last_at: string | null;
  last_number: number | null;
};
const pageSize = 12;
export function Dashboard({
  open,
  options,
}: {
  options: Choices;
  open: (p: Project) => void;
}) {
  const [q, search] = useState("");
  const [filters, filter] = useState({
    domain: "all",
    discipline: "",
    project_type: "",
  });
  const { domain, discipline, project_type } = filters;
  const [order, sort] = useState("newest");
  const [offset, page] = useState(0);
  const [reload, refresh] = useState(0);
  const [result, set] = useState<{ items: Card[]; more: boolean }>();
  const [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    set(undefined);
    warn("");
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        q,
        domain,
        ...(discipline ? { discipline } : {}),
        ...(project_type ? { project_type } : {}),
        order,
        offset: String(offset),
        limit: String(pageSize),
      });
      request("dashboard?" + params)
        .then((data) => {
          if (live) set(data);
        })
        .catch((e) => {
          if (live) warn(String(e));
        });
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, domain, discipline, project_type, order, offset, reload]);
  return (
    <section>
      <h2>My projects</h2>
      <label>
        Search all projects
        <input
          type="search"
          maxLength={80}
          value={q}
          placeholder="Project name"
          onChange={(e) => {
            search(e.target.value);
            page(0);
          }}
        />
      </label>
      <div className="pair">
        <Classification
          options={options}
          filter
          values={filters}
          change={(next) => {
            filter(next);
            page(0);
          }}
        />
        <label>
          Sort projects
          <select
            value={order}
            onChange={(e) => {
              sort(e.target.value);
              page(0);
            }}
          >
            <option value="newest">Newest created</option>
            <option value="oldest">Oldest created</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </label>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p role="status">
          {!result
            ? "Loading projects…"
            : result.items.length
              ? "Page " +
                (1 + offset / pageSize) +
                " · " +
                result.items.length +
                " shown"
              : "No projects here. Change the filters or create a project."}
        </p>
      )}
      {result?.items.map((p) => {
        const counts = p.check?.counts;
        return (
          <button className="projectRow" key={p._id} onClick={() => open(p)}>
            <Icon name={p.domain === "rover" ? "wheel" : "chip"} />
            <span>
              <strong>{p.name}</strong>
              <small>
                {labelText(p, options)} · Created{" "}
                {new Date(p.created_at).toLocaleDateString()}
              </small>
              <b data-state={p.state}>
                {p.number ? "R" + p.number + " · " : ""}
                {p.state}
                {p.state === "Outdated" ? " · latest unchecked" : ""}
              </b>
              {p.last_at && (
                <small>
                  Last checked R{p.last_number} ·{" "}
                  {new Date(p.last_at).toLocaleString()}
                </small>
              )}
              {p.check && (
                <small>
                  R{p.number} · Engine {p.check.engine ?? "unknown"} ·{" "}
                  {new Date(p.check.created_at).toLocaleString()}
                </small>
              )}
              {counts && (
                <small>
                  {Object.entries(counts)
                    .filter(([, n]) => n > 0)
                    .map(
                      ([k, n]) =>
                        n + " " + k.toLowerCase().replaceAll("_", " "),
                    )
                    .join(" · ")}
                </small>
              )}
            </span>
            →
          </button>
        );
      })}
      <div className="portLinks">
        <button disabled={!offset} onClick={() => page(offset - pageSize)}>
          Previous
        </button>
        <button onClick={() => refresh(reload + 1)}>Refresh projects</button>
        <button
          disabled={!result?.more}
          onClick={() => page(offset + pageSize)}
        >
          Next
        </button>
      </div>
    </section>
  );
}
