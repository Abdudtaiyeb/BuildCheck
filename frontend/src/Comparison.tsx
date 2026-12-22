import { Outcomes, type Jump } from "./Outcomes";
import { useState, useEffect } from "react";
import { request } from "./api";

type Version = { _id: string; number: number };
type Snapshot = {
  nodes: { id: string; ports: { id: string }[] }[];
  connections: {
    source: { node: string; port: string };
    target: { node: string; port: string };
  }[];
};
function fields({ nodes, connections, ...settings }: Snapshot) {
  const rows = new Map<string, string>();
  function add(path: string, v: unknown) {
    if (v !== null && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) add(path + " · " + k, x);
    } else rows.set(path, v == null ? "Unknown" : JSON.stringify(v));
  }
  add("Design", settings);
  for (const { id, ports, ...part } of nodes) {
    add("Part " + JSON.stringify(id), part);
    for (const { id: pid, ...port } of ports)
      add("Port " + JSON.stringify([id, pid]), port);
  }
  for (const { source: a, target: b } of connections) {
    const key =
      "Wire " +
      JSON.stringify([a.node, a.port]) +
      " → " +
      JSON.stringify([b.node, b.port]);
    rows.set(key, String(Number(rows.get(key) ?? 0) + 1));
  }
  return rows;
}
function difference(left: Snapshot, right: Snapshot) {
  const a = fields(left),
    b = fields(right);
  return Array.from(new Set([...a.keys(), ...b.keys()]))
    .sort()
    .filter((k) => a.get(k) !== b.get(k))
    .map((k) => [k, a.get(k) ?? "Absent", b.get(k) ?? "Absent"]);
}
export function Comparison({
  active,
  versions,
  jump,
  dirty,
}: {
  active: string;
  versions: Version[];
  jump: Jump;
  dirty: boolean;
}) {
  const others = versions.filter((v) => v._id !== active);
  const [base, pick] = useState(others[0]._id);
  const [rows, set] = useState<string[][]>();
  const [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    set(undefined);
    warn("");
    Promise.all([base, active].map((id) => request("revisions/" + id)))
      .then(([a, b]) => {
        if (live) set(difference(a.design, b.design));
      })
      .catch(() => {
        if (live) warn("Unable to load saved snapshots.");
      });
    return () => {
      live = false;
    };
  }, [base, active]);
  const label = (id: string) =>
    "R" + versions.find((v) => v._id === id)?.number;
  return (
    <section className="compare">
      <h3>Compare saved designs</h3>
      <p>Read only · Draft edits excluded.</p>
      <label>
        Compare against
        <select
          value={base}
          onChange={(e) => {
            set(undefined);
            pick(e.target.value);
          }}
        >
          {others.map((v) => (
            <option key={v._id} value={v._id}>
              R{v.number}
            </option>
          ))}
        </select>
      </label>
      <Outcomes
        key={base}
        ids={[base, active]}
        labels={[label(base), label(active)]}
        jump={jump}
        dirty={dirty}
      />
      <h3>Design changes</h3>
      <p role="status">
        {error || (rows ? rows.length + " differences" : "Loading snapshots…")}
      </p>
      {rows && rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Field</th>
              <th>{label(base)}</th>
              <th>{label(active)} · selected</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([path, a, b]) => (
              <tr key={path}>
                <th scope="row">{path}</th>
                <td>{a}</td>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
