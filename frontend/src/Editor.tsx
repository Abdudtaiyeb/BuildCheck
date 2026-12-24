import { Icon } from "./Visuals";
import { ComponentLibrary, type Starter } from "./ComponentLibrary";
import { Energy, type Battery } from "./Energy";
import type { Endpoint } from "./Findings";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  useUpdateNodeInternals,
  MarkerType,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
type Port = {
  id: string;
  kind: string;
  direction: string;
  voltage_v?: number | null;
  current_a?: number | null;
  max_v?: number | null;
  min_v?: number | null;
  protocol?: string | null;
  address?: number | null;
};
type Part = {
  cost_inr?: number | null;
  source_note?: string | null;
  based_on?: { key: string; version: number } | null;
  id: string;
  label: string;
  mass_kg?: number | null;
  ports: Port[];
  position?: { x: number; y: number };
  capabilities?: string[];
};
type End = Endpoint;
type Design = {
  budget_inr?: number | null;
  wheel_radius_m?: number | null;
  loaded_rpm?: number | null;
  incline_deg?: number | null;
  battery?: Battery | null;
  nodes: Part[];
  connections: { source: End; target: End }[];
  mass_limit_kg?: number | null;
  rolling_coefficient?: number | null;
  required_capabilities?: string[];
};
const colors: Record<string, string> = {
  power: "#994509",
  signal: "#2163bc",
  mechanical: "#047564",
};
function Card({ id, data }: { id: string; data: Part }) {
  const update = useUpdateNodeInternals();
  useEffect(() => update(id), [data.ports, id, update]);
  return (
    <div className="part">
      <strong>
        <Icon
          name={
            data.ports.some((p) => p.kind === "mechanical")
              ? "wheel"
              : data.ports.some(
                    (p) => p.direction === "out" && p.kind === "power",
                  )
                ? "bolt"
                : "chip"
          }
        />
        {data.label}
      </strong>
      <div>{data.mass_kg ?? "?"} kg</div>
      {data.ports.map((p) => (
        <div
          key={p.id}
          style={{
            position: "relative",
            textAlign: p.direction === "in" ? "left" : "right",
            color: colors[p.kind],
          }}
        >
          <Handle
            id={p.id}
            type={p.direction === "in" ? "target" : "source"}
            position={p.direction === "in" ? Position.Left : Position.Right}
            style={{ background: colors[p.kind], width: 14, height: 14 }}
          />
          <b>{p.direction === "in" ? "IN" : "OUT"}</b> {p.id} · {p.kind}{" "}
          {p.kind === "power"
            ? ((p.direction === "out" ? p.voltage_v : p.max_v) ?? "?") + " V"
            : ""}
        </div>
      ))}
    </div>
  );
}
const nodeTypes = { part: Card };
function quantity(s: string) {
  return s === "" ? null : Number(s);
}
function Tags({
  name,
  tags,
  set,
}: {
  name: string;
  tags?: string[];
  set: (v: string[]) => void;
}) {
  return (
    <label>
      {name} (comma separated)
      <input
        key={JSON.stringify(tags)}
        defaultValue={tags?.join(", ")}
        onBlur={(e) => {
          const next = e.target.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          if (JSON.stringify(next) !== JSON.stringify(tags ?? [])) set(next);
        }}
      />
    </label>
  );
}
export function Editor({
  classification,
  request,
  focusPort,
  value,
  change,
  rover,
}: {
  classification: string;
  focusPort?: Endpoint;
  request: (path: string, data?: unknown) => Promise<any>;
  value: string;
  change: (s: string) => void;
  rover: boolean;
}) {
  const d: Design = JSON.parse(value);
  const [selected, choose] = useState(d.nodes[0]?.id);
  const [kind, type] = useState("power");
  const [dir, direction] = useState("in");
  const [error, warn] = useState("");
  const part = d.nodes.find((n) => n.id === selected);
  type Entry = { _id: string; key: string; version: number; part: Part };
  const [entries, catalog] = useState<Entry[]>([]);
  const [chosen, selectEntry] = useState("");
  const [saving, setSaving] = useState(false);
  const [more, setMore] = useState(false);
  const entry = entries.find((e) => e._id === chosen);
  async function list(offset = 0) {
    try {
      const page: Entry[] = await request("components?offset=" + offset);
      catalog(offset ? [...entries, ...page] : page);
      setMore(page.length === 50);
      if (!offset) selectEntry(page[0]?._id ?? "");
    } catch (e) {
      warn(String(e));
    }
  }
  useEffect(() => {
    list();
  }, []);
  async function publish() {
    if (!part) return;
    setSaving(true);
    try {
      await request("components", { key: part.label, part });
      await list();
      warn("");
    } catch (e) {
      warn(String(e));
    } finally {
      setSaving(false);
    }
  }
  function insert() {
    if (!entry) return;
    append({
      ...entry.part,
      id: crypto.randomUUID(),
      based_on: { key: entry.key, version: entry.version },
    });
  }
  function update(fields: Partial<Design>) {
    change(JSON.stringify({ ...d, ...fields }));
  }
  function modify(fields: Partial<Part>) {
    update({
      nodes: d.nodes.map((n) => (n === part ? { ...n, ...fields } : n)),
    });
  }
  function add(starter: Starter) {
    const id = crypto.randomUUID();
    const label = starter.name === "Blank" ? "Part" : starter.name;
    const item = {
      id,
      label: label + " " + (d.nodes.length + 1),
      ports: starter.ports.map((p) => ({ ...p })),
    };
    append(item);
  }
  function append(item: Part) {
    if (d.nodes.length >= 200)
      return warn("Design limit reached (200 components).");
    // Avoid covering an existing example node when appending to a custom layout.
    const occupied = d.nodes.map((n, i) => ({
      ...(n.position ?? { x: (i % 2) * 260, y: Math.floor(i / 2) * 210 }),
      height: 120 + n.ports.length * 38,
    }));
    let x = 0,
      y = 0;
    for (let i = 0; i <= occupied.length * 10; i++) {
      x = (i % 3) * 285;
      y = Math.floor(i / 3) * 270;
      if (
        !occupied.some(
          (p) =>
            Math.abs(p.x - x) < 235 &&
            y < p.y + p.height &&
            y + 120 + item.ports.length * 38 > p.y,
        )
      )
        break;
    }
    const nodes = [...d.nodes, { ...item, position: { x, y } }];
    update({ nodes });
    choose(item.id);
    warn("");
    requestAnimationFrame(() =>
      flow.current?.fitView({
        nodes: nodes.map((n) => ({ id: n.id })),
        padding: 0.16,
        duration: 0,
        maxZoom: 1,
      }),
    );
  }
  function remove(port?: string) {
    const affected = d.connections.filter((e) =>
      [e.source, e.target].some(
        (x) => x.node === selected && (!port || port === x.port),
      ),
    );
    if (
      affected.length &&
      !confirm("Remove " + affected.length + " attached connection(s) too?")
    )
      return;
    const keep = (e: End) => e.node !== selected || (port && e.port !== port);
    update({
      nodes: port
        ? d.nodes.map((n) =>
            n === part
              ? { ...n, ports: n.ports.filter((p) => p.id !== port) }
              : n,
          )
        : d.nodes.filter((n) => n !== part),
      connections: d.connections.filter(
        (e) => keep(e.source) && keep(e.target),
      ),
    });
  }
  function connect(c: Connection) {
    const a = d.nodes
      .find((n) => n.id === c.source)
      ?.ports.find((p) => p.id === c.sourceHandle);
    const b = d.nodes
      .find((n) => n.id === c.target)
      ?.ports.find((p) => p.id === c.targetHandle);
    if (
      !a ||
      !b ||
      a.kind !== b.kind ||
      a.direction !== "out" ||
      b.direction !== "in" ||
      c.source === c.target
    )
      return warn(
        "Connect matching output and input types on different parts.",
      );
    if (
      d.connections.some(
        (e) => e.target.node === c.target && e.target.port === b.id,
      )
    )
      return warn("Disconnect the existing driver first.");
    warn("");
    setWire("");
    setTarget("");
    update({
      connections: [
        ...d.connections,
        {
          source: { node: c.source, port: a.id },
          target: { node: c.target, port: b.id },
        },
      ],
    });
  }
  const [wire, setWire] = useState("");
  const [target, setTarget] = useState("");
  const endpoints = d.nodes.flatMap((n, i) =>
    n.ports.map((p) => ({
      id: JSON.stringify([n.id, p.id]),
      node: n.id,
      p,
      label: i + 1 + " · " + n.label + " / " + p.id + " · " + p.kind,
    })),
  );
  const source = endpoints.find((e) => e.id === wire);
  const blocked = (e: (typeof endpoints)[number]) =>
    !source
      ? ""
      : e.node === source?.node
        ? "Same part"
        : e.p.kind !== source?.p.kind
          ? "Wrong type"
          : d.connections.some(
                (c) => c.target.node === e.node && c.target.port === e.p.id,
              )
            ? "In use"
            : "";
  const dest = endpoints.find((e) => e.id === target);
  const [collapsed, collapse] = useState(false);
  const portRow = useRef<HTMLDivElement>(null);
  const flow = useRef<{
    fitView: (options: {
      nodes: { id: string }[];
      duration: number;
      maxZoom: number;
      padding: number;
    }) => Promise<boolean>;
  } | null>(null);
  useLayoutEffect(() => {
    // Select before paint so the next frame always has the requested inspector row.
    if (!focusPort) return;
    const { node, port } = focusPort;
    if (
      !d.nodes.some((n) => n.id === node && n.ports.some((p) => p.id === port))
    ) {
      warn("That port is unavailable. Check the saved revision again.");
      return;
    }
    choose(node);
    collapse(false);
    warn("");
    const frame = requestAnimationFrame(() => {
      const duration = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 160;
      flow.current?.fitView({
        nodes: [{ id: node }],
        duration,
        maxZoom: 1,
        padding: 0.2,
      });
      portRow.current?.focus({ preventScroll: true });
      portRow.current?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPort]);

  return (
    <div className={"studio" + (collapsed ? " wide" : "")}>
      <section className="board">
        <div className="boardHead">
          <div>
            <small className="classification">{classification}</small>
            <h2>Diagram</h2>
          </div>
          <span>
            {d.nodes.length} {d.nodes.length === 1 ? "part" : "parts"} ·{" "}
            {d.connections.length}{" "}
            {d.connections.length === 1 ? "wire" : "wires"}
          </span>
          <button
            className="link"
            aria-controls="properties"
            aria-expanded={!collapsed}
            onClick={() => collapse(!collapsed)}
          >
            {collapsed ? "Show inspector" : "Hide inspector"}
          </button>
        </div>
        <div className="canvas">
          <ReactFlow
            onInit={(instance) => {
              flow.current = instance;
            }}
            fitView
            fitViewOptions={{ maxZoom: 1, padding: 0.16 }}
            nodeTypes={nodeTypes}
            nodes={d.nodes.map((n, i) => ({
              id: n.id,
              type: "part",
              data: n,
              selected: n === part,
              position: n.position ?? {
                x: (i % 2) * 260,
                y: Math.floor(i / 2) * 210,
              },
            }))}
            edges={d.connections.map((e, i) => {
              const kind =
                d.nodes
                  .find((n) => n.id === e.source.node)
                  ?.ports.find((p) => p.id === e.source.port)?.kind ?? "";
              return {
                id: String(i),
                source: e.source.node,
                sourceHandle: e.source.port,
                target: e.target.node,
                targetHandle: e.target.port,
                markerEnd: { type: MarkerType.ArrowClosed },
                style: {
                  stroke: colors[kind] ?? "#465d64",
                  strokeWidth: 3,
                  strokeDasharray:
                    kind === "signal"
                      ? "7 4"
                      : kind === "mechanical"
                        ? "2 3"
                        : undefined,
                },
              };
            })}
            onNodesChange={(changes) => {
              const moves = changes.filter(
                (c) => c.type === "position" && c.position,
              );
              if (moves.length)
                update({
                  nodes: d.nodes.map((n) => {
                    const m = moves.find(
                      (c) => c.type === "position" && c.id === n.id,
                    );
                    return m?.type === "position"
                      ? { ...n, position: m.position }
                      : n;
                  }),
                });
            }}
            onNodeClick={(_, n) => {
              choose(n.id);
              collapse(false);
            }}
            onConnect={connect}
            deleteKeyCode={null}
          >
            <Background />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>

        <div className="wires">
          <span>━ Power</span>
          <span>┄ Signal</span>
          <span>┈ Mechanical</span>
        </div>
        <p>
          Drag a right output to a matching left input, or choose ports below.
        </p>
        {error && <article role="alert">{error}</article>}
        <details>
          <summary>Connect ports</summary>
          <div role="status">
            {source &&
              endpoints
                .filter((e) => e.p.direction === "in" && blocked(e))
                .map((e) => (
                  <p key={e.id}>
                    {e.label} · {blocked(e)}.{" "}
                    {blocked(e) === "In use"
                      ? "Disconnect its driver first."
                      : "Choose a matching input on another component."}
                  </p>
                ))}
          </div>
          <div className="pair">
            <label>
              Output
              <select
                value={source?.id ?? ""}
                onChange={(e) => {
                  setWire(e.target.value);
                  setTarget("");
                }}
              >
                <option value="">Choose output</option>
                {endpoints
                  .filter((e) => e.p.direction === "out")
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Input
              <select
                disabled={!source}
                value={dest?.id ?? ""}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">Choose input</option>
                {endpoints
                  .filter((e) => e.p.direction === "in")
                  .map((e) => {
                    const reason = blocked(e);
                    return (
                      <option key={e.id} value={e.id} disabled={!!reason}>
                        {e.label}
                        {reason && " • " + reason}
                      </option>
                    );
                  })}
              </select>
            </label>
            <button
              disabled={!source || !dest}
              onClick={() =>
                source &&
                dest &&
                connect({
                  source: source.node,
                  sourceHandle: source.p.id,
                  target: dest.node,
                  targetHandle: dest.p.id,
                })
              }
            >
              Connect wire
            </button>
          </div>
        </details>
        {d.connections.map((e, i) => {
          const name = (end: End) =>
            d.nodes.find((n) => n.id === end.node)?.label + " / " + end.port;
          return (
            <button
              key={i}
              className="link"
              onClick={() =>
                update({ connections: d.connections.filter((x) => x !== e) })
              }
            >
              Disconnect {name(e.source)} → {name(e.target)}
            </button>
          );
        })}
      </section>
      <aside id="properties" hidden={collapsed}>
        <h2>Inspector</h2>
        <label>
          Selected component{" "}
          <select
            aria-label="Selected component"
            value={part?.id ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Choose component</option>
            {d.nodes.map((n, i) => (
              <option key={n.id} value={n.id}>
                {i + 1} · {n.label}
              </option>
            ))}
          </select>
        </label>
        <ComponentLibrary insert={add} full={d.nodes.length >= 200} />
        <details>
          <summary>Shared component catalog</summary>
          <p>
            Save the selected part under its current name. Reusing a name adds a
            version. Inserted parts are editable copies.
          </p>
          <button disabled={!part || saving} onClick={publish}>
            Save catalog version
          </button>
          <select
            aria-label="Catalog version"
            value={chosen}
            onChange={(e) => selectEntry(e.target.value)}
          >
            {entries.map((e) => (
              <option key={e._id} value={e._id}>
                {e.key} · v{e.version}
              </option>
            ))}
          </select>
          <button disabled={!entry || d.nodes.length >= 200} onClick={insert}>
            Insert catalog copy
          </button>
          {more && (
            <button onClick={() => list(entries.length)}>
              Load older versions
            </button>
          )}
        </details>
        {part?.based_on && (
          <small>
            Based on {part.based_on.key} · v{part.based_on.version}
          </small>
        )}
        {part && (
          <div key={part.id} className="inspector">
            <div className="pair">
              <label>
                Component name
                <input
                  maxLength={80}
                  value={part.label}
                  onChange={(e) => modify({ label: e.target.value })}
                />
              </label>
              <label>
                Mass (kg)
                <input
                  type="number"
                  step="any"
                  value={part.mass_kg ?? ""}
                  onChange={(e) =>
                    modify({ mass_kg: quantity(e.target.value) })
                  }
                />
              </label>
            </div>
            <div className="pair">
              <label>
                Item cost (INR)
                <input
                  type="number"
                  min="0"
                  step=".01"
                  value={part.cost_inr ?? ""}
                  onChange={(e) =>
                    modify({ cost_inr: quantity(e.target.value) })
                  }
                />
              </label>
              <label>
                Source or price date
                <input
                  maxLength={80}
                  value={part.source_note ?? ""}
                  onChange={(e) =>
                    modify({ source_note: e.target.value.trimStart() || null })
                  }
                />
              </label>
            </div>
            <Tags
              name="Capabilities"
              tags={part.capabilities}
              set={(capabilities) => modify({ capabilities })}
            />
            {part.ports.map((p) => {
              const key = p.direction === "in" ? "max_v" : "voltage_v";
              const updatePort = (changes: Partial<Port>) =>
                modify({
                  ports: part.ports.map((q) =>
                    q === p ? { ...q, ...changes } : q,
                  ),
                });

              return (
                <div
                  key={p.id}
                  className="pair portRow"
                  tabIndex={-1}
                  role="group"
                  aria-label={part.id + " / " + p.id}
                  ref={
                    focusPort?.node === part.id && focusPort.port === p.id
                      ? portRow
                      : null
                  }
                >
                  <label>
                    <b>{p.direction === "in" ? "IN" : "OUT"}</b> {p.id} ·{" "}
                    {p.kind} {p.direction}{" "}
                    {p.kind === "power" && (
                      <>
                        {p.direction === "in" ? "limit" : "supply"} (V)
                        <input
                          type="number"
                          step="any"
                          value={p[key] ?? ""}
                          onChange={(e) =>
                            modify({
                              ports: part.ports.map((q) =>
                                q === p
                                  ? { ...p, [key]: quantity(e.target.value) }
                                  : q,
                              ),
                            })
                          }
                        />
                      </>
                    )}
                  </label>
                  {p.kind === "power" && (
                    <label>
                      {p.direction === "out" ? "Rating" : "Demand"} (A)
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={p.current_a ?? ""}
                        onChange={(e) =>
                          modify({
                            ports: part.ports.map((q) =>
                              q === p
                                ? { ...q, current_a: quantity(e.target.value) }
                                : q,
                            ),
                          })
                        }
                      />
                    </label>
                  )}
                  {p.kind === "power" && p.direction === "in" && (
                    <label>
                      {p.id} minimum (V)
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={p.min_v ?? ""}
                        onChange={(e) =>
                          updatePort({ min_v: quantity(e.target.value) })
                        }
                      />
                    </label>
                  )}
                  {p.kind === "signal" && (
                    <label>
                      {p.id} protocol
                      <select
                        value={p.protocol ?? ""}
                        onChange={(e) =>
                          updatePort({
                            protocol: e.target.value || null,
                            address: null,
                          })
                        }
                      >
                        <option value="">Unknown</option>
                        {["I2C", "UART", "SPI", "GPIO"].map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {p.protocol === "I2C" && p.direction === "in" && (
                    <label>
                      {p.id} address (decimal 8–119)
                      <input
                        type="number"
                        min="8"
                        max="119"
                        value={p.address ?? ""}
                        onChange={(e) =>
                          updatePort({ address: quantity(e.target.value) })
                        }
                      />
                    </label>
                  )}
                  <button className="link" onClick={() => remove(p.id)}>
                    Remove port
                  </button>
                </div>
              );
            })}
            <div className="pair">
              <select
                aria-label="Port type"
                value={kind}
                onChange={(e) => type(e.target.value)}
              >
                {Object.keys(colors).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <select
                aria-label="Direction"
                value={dir}
                onChange={(e) => direction(e.target.value)}
              >
                <option>in</option>
                <option>out</option>
              </select>
              <button
                onClick={() => {
                  let i = 1;
                  while (part.ports.some((p) => p.id === dir + i)) i++;
                  modify({
                    ports: [
                      ...part.ports,
                      { id: dir + i, kind, direction: dir },
                    ],
                  });
                }}
              >
                Add port
              </button>
            </div>
            <button className="link" onClick={() => remove()}>
              Remove component and wires
            </button>
          </div>
        )}
        <details>
          <summary>Design requirements</summary>
          <label>
            Project budget (INR)
            <input
              type="number"
              min="0"
              step=".01"
              value={d.budget_inr ?? ""}
              onChange={(e) => update({ budget_inr: quantity(e.target.value) })}
            />
          </label>
          {rover && (
            <>
              <p>
                Steady uphill motion. Leave incline blank for level ground. Use
                RPM measured at the loaded wheel.
              </p>
              {(
                [
                  ["wheel_radius_m", "Wheel radius (m)"],
                  ["loaded_rpm", "Loaded RPM"],
                  ["incline_deg", "Incline (degrees)"],
                ] as const
              ).map(([key, name]) => (
                <label key={key}>
                  {name}
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={d[key] ?? ""}
                    onChange={(e) =>
                      update({ [key]: quantity(e.target.value) })
                    }
                  />
                </label>
              ))}
            </>
          )}
          <Tags
            name="Required capabilities"
            tags={d.required_capabilities}
            set={(required_capabilities) => update({ required_capabilities })}
          />
          <label>
            Mass limit (kg)
            <input
              type="number"
              step="any"
              value={d.mass_limit_kg ?? ""}
              onChange={(e) =>
                update({ mass_limit_kg: quantity(e.target.value) })
              }
            />
          </label>
          {rover && (
            <label>
              Rolling coefficient
              <input
                type="number"
                step="any"
                value={d.rolling_coefficient ?? ""}
                onChange={(e) =>
                  update({ rolling_coefficient: quantity(e.target.value) })
                }
              />
            </label>
          )}
        </details>
        <Energy plan={d.battery} save={(battery) => update({ battery })} />
      </aside>
    </div>
  );
}
