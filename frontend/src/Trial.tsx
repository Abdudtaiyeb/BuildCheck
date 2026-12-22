import { track } from "./marker";
import { useEffect, useState, useRef } from "react";
type Point = { x: number; y: number; t: number };
type Sample = [number, number, number];
export function Trace({ rows }: { rows: Sample[] }) {
  if (!rows?.length) return null;
  const xs = rows.map((r) => r[1]),
    ys = rows.map((r) => r[2]);
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys);
  const scale = Math.min(
    268 / (xmax - xmin || 1e-12),
    148 / (ymax - ymin || 1e-12),
  );
  const x = (r: Sample) => 150 + (r[1] - (xmin + xmax) / 2) * scale;
  const y = (r: Sample) => 90 - (r[2] - (ymin + ymax) / 2) * scale;
  const path = rows
    .map(
      (r, i) =>
        (i && r[0] - rows[i - 1][0] <= 1 ? "L" : "M") + x(r) + " " + y(r),
    )
    .join(" ");
  return (
    <figure>
      <svg role="img" aria-label="Recorded XY path" viewBox="0 0 300 180">
        <path d={path} fill="none" stroke="#136f64" strokeWidth="2" />
        {[rows[0], rows[rows.length - 1]].map((r, i) => (
          <circle
            key={i}
            cx={x(r)}
            cy={y(r)}
            r={5}
            fill={i ? "#b95510" : "#126551"}
          />
        ))}
      </svg>
      <figcaption>
        XY in metres · equal scale · orange end · gaps over 1 s omitted
      </figcaption>
    </figure>
  );
}

export function Trial({ load }: { load: (s: string) => void }) {
  const [running, run] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const [src, setSrc] = useState("");
  const [points, set] = useState<Point[]>([]);
  const [length, change] = useState("1");
  const [error, warn] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  const [a, b] = points;
  const distance = b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  const scale = Number(length) / distance;
  const valid = distance >= 10 && Number.isFinite(scale) && scale > 0;
  async function automatic() {
    const controller = new AbortController();
    abort.current = controller;
    run(true);
    warn("");
    try {
      const found = await track(video.current!, controller.signal);
      set([a, b, ...found]);
    } catch (e) {
      warn(String(e));
    } finally {
      run(false);
    }
  }
  function mark(e: React.MouseEvent<HTMLVideoElement>) {
    if (running) return;
    const v = e.currentTarget,
      box = v.getBoundingClientRect();
    if (!v.paused || v.seeking || v.readyState < 2)
      return warn("Pause on a decoded frame first.");
    if (points.length >= 502) return warn("Limit of 500 measurements.");
    const p = {
      x: ((e.clientX - box.left) * v.videoWidth) / box.width,
      y: ((e.clientY - box.top) * v.videoHeight) / box.height,
      t: v.currentTime,
    };
    if (points.length === 1 && Math.hypot(p.x - a.x, p.y - a.y) < 10)
      return warn("Use reference marks at least 10 pixels apart.");
    if (points.length > 2 && p.t <= points.at(-1)!.t)
      return warn("Seek to a later time.");
    set([...points, p]);
    warn("");
  }
  return (
    <>
      <label>
        Import local CSV
        <input
          type="file"
          accept=".csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 100000) return warn("CSV exceeds 100 KB");
            try {
              load(await f.text());
              warn("");
            } catch {
              warn("Unable to read file");
            }
          }}
        />
      </label>
      <details>
        <summary>Measure from video</summary>
        <p>
          Use a stationary overhead camera and a flat surface. Pick two scale
          marks, then click the same object once per paused time. Keep intervals
          ≤ 1 s. Browser time is approximate.
        </p>
        <input
          type="file"
          disabled={running}
          aria-label="Local video"
          accept="video/webm,video/mp4"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (
              !["video/webm", "video/mp4"].includes(f.type) ||
              f.size > 100000000
            )
              return warn("Choose MP4 or WebM up to 100 MB");
            setSrc(URL.createObjectURL(f));
            set([]);
            warn("");
          }}
        />
        {src && (
          <>
            <label>
              Reference length (m)
              <input
                disabled={running}
                type="number"
                step="any"
                value={length}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <div className="frame">
              <video
                ref={video}
                src={src}
                onClick={mark}
                muted
                playsInline
                preload="auto"
                onError={() => warn("Clip cannot be decoded by this browser.")}
              />
              {points.map((p, i) => (
                <i
                  key={i}
                  style={{
                    left: (p.x / video.current!.videoWidth) * 100 + "%",
                    top: (p.y / video.current!.videoHeight) * 100 + "%",
                    background: i < 2 ? "#ffbc24" : "#14dfca",
                  }}
                />
              ))}
            </div>
            <label>
              Seek (s)
              <input
                disabled={running}
                type="number"
                min="0"
                step="0.1"
                defaultValue="0"
                onChange={(e) => {
                  const v = video.current!;
                  if (Number.isFinite(v.duration))
                    v.currentTime = Math.min(
                      v.duration,
                      Math.max(0, Number(e.target.value)),
                    );
                }}
              />
            </label>
            <p>
              {points.length < 2
                ? "Select scale point " + (points.length + 1)
                : "Samples: " +
                  (points.length - 2) +
                  " · " +
                  (valid
                    ? scale.toPrecision(4) + " m/px"
                    : "Check reference length")}
            </p>
            <p>
              Optional: one bright green dot on a plain background, overhead
              clip ≤ 30 s. Samples every 0.2 s. Review the overlay before use.
            </p>
            {running ? (
              <button onClick={() => abort.current?.abort()}>
                Cancel tracking
              </button>
            ) : (
              <button
                disabled={!valid || points.length !== 2}
                onClick={automatic}
              >
                Track green marker
              </button>
            )}
            <button
              disabled={running}
              className="link"
              onClick={() => {
                set(points.slice(0, -1));
                warn("");
              }}
            >
              Undo point
            </button>
            <button
              disabled={!valid || points.length < 4}
              onClick={() =>
                load(
                  [
                    "t_s,x_m,y_m",
                    ...points
                      .slice(2)
                      .map((p) =>
                        [p.t, (p.x - a.x) * scale, (a.y - p.y) * scale].join(
                          ",",
                        ),
                      ),
                  ].join("\n"),
                )
              }
            >
              Use video samples
            </button>
          </>
        )}
      </details>
      {error && <article role="alert">{error}</article>}
    </>
  );
}
