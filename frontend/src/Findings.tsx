const badges = {
  FAIL: ["×", "Failed"],
  UNKNOWN: ["?", "Unknown"],
  TEST_REQUIRED: ["◇", "Test required"],
  CONDITIONAL: ["△", "Conditional"],
  PASS: ["✓", "Passed"],
};
type Status = keyof typeof badges;
export type Endpoint = { node: string; port: string };
type Reading = {
  actual: number | null;
  limit: number | null;
  margin: number | null;
  unit: string;
  lower_bound: boolean;
};
function ReadingLine({ reading: r }: { reading: Reading }) {
  const fmt = (v: number | null) =>
    v == null ? "Unknown" : Number(v.toPrecision(6)) + " " + r.unit;
  return (
    <p className="reading">
      Actual {r.lower_bound && r.actual != null ? "≥ " : ""}
      {fmt(r.actual)} · Limit {fmt(r.limit)} · Margin {fmt(r.margin)}
    </p>
  );
}
export type Run = {
  _id: string;
  revision_id: string;
  engine: string;
  counts: Record<Status, number>;
  findings: {
    status: Status;
    rule: string;
    evidence: string;
    rule_version?: string;
    links?: Endpoint[];
    measurement?: Reading | null;
  }[];
  metrics: Record<string, number | number[] | null>;
};
const units: Record<string, string> = {
  mass_kg: "Mass (kg)",
  grade_force_n: "Grade force (N)",
  rolling_force_n: "Rolling force (N)",
  ideal_speed_m_s: "Ideal speed (m/s)",
  total_wheel_torque_nm: "Total wheel torque (N·m)",
  known_cost_inr: "Known cost (INR)",
  load_wh: "Demand (Wh)",
  generated_wh: "Generated (Wh)",
  unserved_wh: "Unserved (Wh)",
  curtailed_wh: "Curtailed (Wh)",
  phase_end_wh: "Phase end energy (Wh)",
  distance_m: "Distance (m)",
  mean_speed_m_s: "Mean speed (m/s)",
  observed_s: "Observed (s)",
  gap_s: "Gaps (s)",
};
export function Metrics({ values }: { values: Run["metrics"] }) {
  return (
    <dl>
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <dt>{units[k] ?? k.replaceAll("_", " ")}</dt>
          <dd>
            {v == null
              ? "Unknown"
              : (Array.isArray(v) ? v : [v])
                  .map((x) => Number(x.toPrecision(5)))
                  .join(" → ")}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function Findings({
  run,
  revision,
  dirty,
  locate,
}: {
  run: Run;
  revision: string;
  dirty: boolean;
  locate: (end: Endpoint) => void;
}) {
  const order = Object.keys(badges) as Status[];
  return (
    <div className="findings">
      <div>
        <small>
          Checked · {revision} · Engine {run.engine}
        </small>
        <h2>
          {run.counts.FAIL ? "Review failed checks" : "Review assumptions"}
        </h2>
        {dirty && (
          <p className="warning">
            Draft edits are excluded. Save and check again.
          </p>
        )}
        <div className="distribution" aria-hidden="true">
          {order.map((s) =>
            run.counts[s] > 0 ? (
              <i key={s} data-status={s} style={{ flex: run.counts[s] }} />
            ) : null,
          )}
        </div>
        <div className="legend">
          {order.map((s) => (
            <span data-status={s} key={s}>
              {badges[s][0]} {badges[s][1]} · {run.counts[s]}
            </span>
          ))}
        </div>
        {order.flatMap((s) =>
          run.findings
            .filter((f) => f.status === s)
            .map((f, i) => (
              <article key={s + i} data-status={s} data-rule={f.rule}>
                <strong>
                  <span>
                    {badges[s][0]} {badges[s][1]}
                  </span>{" "}
                  {f.rule.replaceAll("_", " ")}
                </strong>
                <p>{f.evidence}</p>
                {f.measurement && <ReadingLine reading={f.measurement} />}
                <small>
                  {f.rule} ·{" "}
                  {f.rule_version ? "v" + f.rule_version : "Legacy result"}
                </small>
                <div className="portLinks">
                  {f.links?.map((end) => (
                    <button
                      key={JSON.stringify(end)}
                      disabled={dirty}
                      onClick={() => locate(end)}
                    >
                      Locate {end.node} / {end.port}
                    </button>
                  ))}
                </div>
              </article>
            )),
        )}
      </div>
      <div>
        <h2>Measured and estimated values</h2>
        <Metrics values={run.metrics} />
        <details className="limits">
          <summary>How to read the models</summary>
          <h3>Electrical limits</h3>
          <p>
            Compare DC supply (V) with the minimum and maximum input ratings.
            Margin is supply minus minimum at the floor, maximum minus supply at
            the ceiling. Sum input demand (A) per output. Negative margin means
            over limit. No transient or wiring losses are modeled.
          </p>
          <h3>Signal and bus</h3>
          <p>
            Protocol names must match. I²C addresses 8–119 are decimal. One
            output represents one unsegmented bus. Verify levels, timing,
            pull-ups and pinout physically.
          </p>
          <h3>Battery and cost</h3>
          <p>
            Each constant-power phase uses watts × seconds ÷ 3600 for Wh.
            Stored-side charge and discharge limits, reserve and efficiency
            constrain delivery. Aging and temperature are excluded. INR totals
            use entered item costs only. Missing prices make the total a lower
            bound.
          </p>
          <h3>Ground rover</h3>
          <p>
            Ideal speed = 2π × radius (m) × loaded RPM ÷ 60. Total wheel torque
            (N·m) uses rolling and uphill forces × radius. Blank slope assumes
            level ground. No slip, acceleration or drivetrain losses.
          </p>
          <p>
            Unknown needs more data. Conditional depends on assumptions. Test
            required needs physical evidence. Passing one check does not
            establish readiness.
          </p>
        </details>
        <p>
          Each pass applies to one check. A voltage ceiling alone cannot
          establish compatibility. Confirm conditional estimates on the bench.
        </p>
      </div>
    </div>
  );
}
