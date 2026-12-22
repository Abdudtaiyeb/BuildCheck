import { useMemo, useState } from "react";
type Sample = [number, number, number];
export type Source = {
  method: "csv" | "manual" | "marker" | "mixed";
  reference_m?: number;
  span_px?: number;
  setup?: string;
};
type Trial = {
  _id: string;
  revision_id: string;
  created_at: string;
  trace: Sample[];
  provenance?: Source;
  gap_s: number;
  observed_s: number;
  distance_m: number | null;
};
function fmt(v: number) {
  return Number(v.toPrecision(5));
}
function reason(a: Trial, b: Trial) {
  if (a._id === b._id) return "Choose another trial.";
  if (a.revision_id !== b.revision_id) return "Different revisions.";
  const x = a.provenance,
    y = b.provenance;
  if (!x || !y) return "Legacy trial lacks provenance.";
  if (x.method !== y.method) return "Different measurement methods.";
  if (!x.setup || x.setup !== y.setup)
    return "A matching setup label is required.";
  if (x.reference_m !== y.reference_m || x.span_px !== y.span_px)
    return "Calibration differs.";
  if (a.gap_s || b.gap_s) return "Coverage contains gaps.";
  if (
    !b.trace ||
    a.trace.length !== b.trace.length ||
    a.trace.some(
      ([t], i) =>
        Math.abs(t - a.trace[0][0] - (b.trace[i][0] - b.trace[0][0])) > 1e-6,
    )
  )
    return "Sample timing differs.";
  if (a.distance_m == null || b.distance_m == null)
    return "Missing measured distance.";
}
function series(rows: Sample[]) {
  return rows.map(([t, x, y], i) => {
    const prior = rows[i - 1];
    const dt = i ? t - prior[0] : 0;
    const speed =
      dt > 0 && dt <= 1 ? Math.hypot(x - prior[1], y - prior[2]) / dt : null;
    return { t, x, y, dt, speed };
  });
}
export function Charts({ trial, base }: { trial: Trial; base?: Trial }) {
  const [page, go] = useState(0);
  const rows = useMemo(() => series(trial.trace), [trial]);
  const blocked = base && reason(trial, base);
  const ref = base && !blocked ? series(base.trace) : [];
  const all = rows.concat(ref);
  const xmin = Math.min(...rows.map((p) => p.x)),
    xmax = Math.max(...rows.map((p) => p.x));
  const ymin = Math.min(...rows.map((p) => p.y)),
    ymax = Math.max(...rows.map((p) => p.y));
  const scale = Math.min(
    276 / (xmax - xmin || 1e-12),
    135 / (ymax - ymin || 1e-12),
  );
  const X = (x: number) => 180 + (x - (xmin + xmax) / 2) * scale;
  const Y = (y: number) => 90 - (y - (ymin + ymax) / 2) * scale;
  const start = rows[0].t;
  const span = rows[rows.length - 1].t - start;
  const time = (t: number) => 42 + (288 * t) / span;
  const top = Math.max(...all.map((p) => p.speed ?? 0)) || 1;
  const speed = (s: number) => 151 - (125 * s) / top;
  function line(data: typeof rows) {
    return data
      .map((p) =>
        p.speed === null
          ? ""
          : "M" +
            time(p.t - p.dt - data[0].t) +
            " " +
            speed(p.speed) +
            "H" +
            time(p.t - data[0].t),
      )
      .join(" ");
  }
  const meta = trial.provenance;
  return (
    <div className="plots">
      <h3>Saved trial · {new Date(trial.created_at).toLocaleString()}</h3>
      <p>
        {meta?.method ?? "Legacy · source unknown"} ·{" "}
        {meta?.setup || "No setup label"} · {rows.length} samples
      </p>
      {meta?.span_px && meta.reference_m && (
        <p>
          Calibration · {fmt(meta.reference_m)} m across {fmt(meta.span_px)} px
          · {fmt(meta.reference_m / meta.span_px)} m/px. Flat plane assumed,
          scale unverified.
        </p>
      )}
      <h3>XY path · metres</h3>
      <svg
        viewBox="0 0 360 190"
        role="img"
        aria-label="XY path, equal scale, breaks at gaps"
      >
        <path d="M35 14V165H336" stroke="#879ca9" fill="none" />
        <path
          stroke="#006858"
          strokeWidth="2"
          fill="none"
          d={rows
            .map((p) => (p.speed == null ? "M" : "L") + X(p.x) + " " + Y(p.y))
            .join(" ")}
        />
        <path
          stroke="#154a73"
          strokeWidth="4"
          strokeLinecap="round"
          d={rows.map((p) => "M" + X(p.x) + " " + Y(p.y) + "h0").join(" ")}
        />
        <text x="8" y="14">
          Y ↑
        </text>
        <text x="310" y="182">
          X →
        </text>
      </svg>
      <p>
        X {fmt(xmin)} to {fmt(xmax)} m · Y {fmt(ymin)} to {fmt(ymax)} m. Dots
        are observations. Lines show consecutive displacements only.
      </p>
      <h3>Interval speed · m/s</h3>
      <svg
        viewBox="0 0 360 190"
        role="img"
        aria-label="Mean interval speeds versus elapsed seconds. Blank bands indicate gaps."
      >
        <path d="M42 20V151H330" stroke="#81939b" fill="none" />
        <path
          stroke="#ffdfae"
          strokeWidth="126"
          d={rows
            .filter((p) => p.dt > 1)
            .map(
              (p) =>
                "M" + time(p.t - p.dt - start) + " 88H" + time(p.t - start),
            )
            .join(" ")}
        />
        <path stroke="#00735e" strokeWidth="3" d={line(rows)} />
        {ref.length > 0 && (
          <path
            stroke="#923868"
            strokeDasharray="5 3"
            strokeWidth="2"
            d={line(ref)}
          />
        )}
        <text x="3" y="16">
          {fmt(top)}
        </text>
        <text x="26" y="155">
          0
        </text>
        <text x="42" y="176">
          0
        </text>
        <text x="180" y="176" textAnchor="middle">
          Elapsed (s)
        </text>
        <text x="330" y="176" textAnchor="end">
          {fmt(span)}
        </text>
      </svg>
      <p>
        Solid · interval mean. Shaded gaps exceed 1 s and contribute no speed or
        distance.
      </p>
      <label>
        Coverage · {fmt((100 * trial.observed_s) / span)}% ·{" "}
        {fmt(trial.observed_s)} s observed · {fmt(trial.gap_s)} s missing
        <progress max={span} value={trial.observed_s} />
      </label>
      {base && (
        <p role="status">
          {blocked
            ? "Comparison unavailable · " + blocked
            : "Dashed · baseline. Distance change: " +
              (trial.distance_m! - base.distance_m!).toFixed(3) +
              " m. Confirm both trials used the same conditions."}
        </p>
      )}
      <details>
        <summary>Sample data · {rows.length} rows</summary>
        <table>
          <caption>Speed over the preceding interval</caption>
          <thead>
            <tr>
              {[
                "Time (s)",
                "X (m)",
                "Y (m)",
                "m/s",
                ...(ref.length ? ["Base m/s"] : []),
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page, page + 25).map((p, i) => (
              <tr key={p.t}>
                <td>{p.t}</td>
                <td>{p.x}</td>
                <td>{p.y}</td>
                <td>{p.speed == null ? (p.dt ? "Gap" : "—") : fmt(p.speed)}</td>
                {ref.length > 0 && (
                  <td>
                    {ref[page + i].speed == null
                      ? "—"
                      : fmt(ref[page + i].speed!)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <button disabled={!page} onClick={() => go(page - 25)}>
          Earlier samples
        </button>
        <button
          disabled={page + 25 >= rows.length}
          onClick={() => go(page + 25)}
        >
          Later samples
        </button>
      </details>
    </div>
  );
}
