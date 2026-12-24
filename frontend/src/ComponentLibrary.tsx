import { useState } from "react";
type Kind = "power" | "signal" | "mechanical";
type Socket = { id: string; kind: Kind; direction: "in" | "out" };
export type Starter = {
  name: string;
  category: string;
  ports: Socket[];
  note: string;
};
const input = (id: string, kind: Kind = "power"): Socket => ({
  id,
  kind,
  direction: "in",
});
const output = (id: string, kind: Kind = "power"): Socket => ({
  id,
  kind,
  direction: "out",
});
const supply = input("supply"),
  rail = output("rail"),
  shaft = output("shaft", "mechanical"),
  axle = input("axle", "mechanical");
const control = input("command", "signal"),
  reading = output("reading", "signal");
function group(
  category: string,
  parts: [string, string, ...Socket[]][],
): Starter[] {
  return parts.map(([name, note, ...ports]) => ({
    name,
    note,
    ports,
    category,
  }));
}
const parts: Starter[] = [
  ...group("Custom", [
    ["Blank", "Start from scratch. Add your own ports below."],
  ]),
  ...group("Power and storage", [
    [
      "Battery",
      "Enter the pack’s output ratings. Set Wh and reserve separately under Battery and power phases.",
      output("positive"),
    ],
    [
      "Power supply",
      "Specify the regulated output and continuous current limit.",
      rail,
    ],
    ["Power source", "A generic source with a single rated output.", rail],
    [
      "Solar panel",
      "Output varies with light. Enter generation in each energy phase separately.",
      output("dc"),
    ],
    [
      "DC-DC converter",
      "Enter input and output separately. Conversion losses are not calculated from the diagram.",
      supply,
      rail,
    ],
    [
      "Charge controller",
      "Specify both ports independently. Verify charging limits separately.",
      input("panel"),
      output("charge"),
    ],
  ]),
  ...group("Switching and protection", [
    [
      "Switch",
      "Represents a closed path. Verify contact ratings and switching separately.",
      supply,
      output("switched"),
    ],
    [
      "Fuse",
      "Check fuse type and trip curve separately. A connected fuse does not prove protection.",
      supply,
      output("protected"),
    ],
    [
      "Relay",
      "Control and switched power are separate. No coil or timing simulation.",
      supply,
      control,
      output("switched"),
    ],
  ]),
  ...group("Drives and motion", [
    [
      "DC motor",
      "Use measured input demand. Check startup and stall current separately.",
      supply,
      shaft,
    ],
    [
      "Servo",
      "Verify the signal and stall current. Angle and torque need bench tests.",
      supply,
      control,
      shaft,
    ],
    [
      "Motor controller",
      "Supply demand and motor output are independent entries.",
      supply,
      control,
      output("drive"),
    ],
    [
      "Stepper motor",
      "Simplified driver and motor assembly. No step timing or torque simulation.",
      supply,
      control,
      shaft,
    ],
  ]),
  ...group("Electronics and sensors", [
    [
      "Microcontroller",
      "Choose protocols for each interface and confirm electrical levels.",
      supply,
      input("sense", "signal"),
      output("bus", "signal"),
    ],
    [
      "Sensor",
      "Set a protocol for the reading and confirm voltage levels.",
      supply,
      reading,
    ],
    [
      "Proximity sensor",
      "Generic bus peripheral. Enter its address when selecting I2C.",
      supply,
      input("bus", "signal"),
    ],
    [
      "Moisture sensor",
      "Verify calibration against the actual soil and moisture range.",
      supply,
      reading,
    ],
    [
      "Encoder",
      "Input rotation and a signal output. Verify counts per revolution.",
      supply,
      axle,
      reading,
    ],
    [
      "Logger",
      "Match its input protocol to the source device.",
      supply,
      input("data", "signal"),
    ],
    [
      "Display",
      "Specify its power input and data interface.",
      supply,
      input("data", "signal"),
    ],
  ]),
  ...group("Mechanical and fluid", [
    [
      "Wheel",
      "Set wheel radius in the ground-rover design settings. Verify traction separately.",
      axle,
    ],
    [
      "Gearbox",
      "Mechanical input and output only. No gear ratio or loss calculation.",
      axle,
      shaft,
    ],
    [
      "Pump",
      "Electric pump with an impeller drive. Flow, pressure and head require separate tests.",
      supply,
      shaft,
    ],
    [
      "Conveyor belt",
      "Driven roller assembly. Load and slip require testing.",
      axle,
    ],
    [
      "Valve",
      "Electric actuator and mechanical stem. No fluid model.",
      supply,
      output("stem", "mechanical"),
    ],
  ]),
];
const groups = [...new Set(parts.map((p) => p.category))];
export function ComponentLibrary({
  insert,
  full,
}: {
  insert: (item: Starter) => void;
  full: boolean;
}) {
  const [query, search] = useState("");
  const [chosen, pick] = useState("Blank");
  const matches = parts.filter((p) =>
    [p.name, p.category, ...p.ports.map((t) => t.kind)]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const current = matches.find((p) => p.name === chosen) ?? matches[0];
  return (
    <div className="builtins">
      <small>COMPONENT LIBRARY · {parts.length - 1} + CUSTOM</small>
      <div className="quickParts">
        {["Battery", "DC motor", "Servo"].map((name) => (
          <button
            className="link"
            key={name}
            disabled={full}
            onClick={() => {
              const p = parts.find((t) => t.name === name)!;
              search("");
              pick(name);
              insert(p);
            }}
          >
            + {name}
          </button>
        ))}
      </div>
      <label>
        Search components
        <input
          type="search"
          placeholder="Motor, solar, sensor…"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            pick("");
          }}
        />
      </label>
      <label>
        Component template
        <select
          aria-label="New component template"
          disabled={!current}
          value={current?.name ?? ""}
          onChange={(e) => pick(e.target.value)}
        >
          {!current && <option value="">No matching parts</option>}
          {groups.map((g) => {
            const set = matches.filter((p) => p.category === g);
            return set.length ? (
              <optgroup key={g} label={g}>
                {set.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </optgroup>
            ) : null;
          })}
        </select>
      </label>
      <div aria-live="polite">
        {current ? (
          <>
            <div className="portPreview">
              {current.ports.map((p) => (
                <span key={p.id}>
                  {p.direction.toUpperCase()} · {p.kind} / {p.id}
                </span>
              ))}
            </div>
            <p>{current.note}</p>
          </>
        ) : (
          <p>Clear the search or try a different part.</p>
        )}
        {full && <p>Design limit reached (200 components).</p>}
      </div>
      <button disabled={!current || full} onClick={() => insert(current)}>
        Add component
      </button>
      <p>
        Each copy is editable. Fill in V, A, kg and INR from your own
        specifications. Blank ratings are unknown.
      </p>
    </div>
  );
}
