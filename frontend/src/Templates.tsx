import { useState } from "react";
import { request } from "./api";
import "./templates.css";

type Preview = {
  slug: string;
  name: string;
  fields: string;
  discipline: string;
  profile: string;
  parts: string[];
  lesson: string;
  marker: string;
  limits: string;
};

export function Templates({ create }: { create: (slug: string) => void }) {
  const [items, setItems] = useState<Preview[]>([]);
  const [selected, select] = useState("");
  const [loading, load] = useState(false);
  const [error, warn] = useState("");
  async function preview() {
    if (loading || items.length) return;
    load(true);
    warn("");
    try {
      const choices: Preview[] = await request("templates");
      if (!choices.length) throw Error("No examples available.");
      setItems(choices);
    } catch (e) {
      warn(String(e));
    } finally {
      load(false);
    }
  }
  const item = items.find((x) => x.slug === selected) ?? items[0];
  return (
    <details
      className="templates"
      onToggle={(e) => {
        if (e.currentTarget.open) void preview();
      }}
    >
      <summary>
        Engineering templates <span>10 projects · 2 revisions each</span>
      </summary>
      {loading && <p role="status">Loading examples…</p>}
      {error && (
        <p role="alert">
          {error} <button onClick={preview}>Retry</button>
        </p>
      )}
      {item && (
        <div className="templateGrid">
          <div>
            <label>
              Choose a template
              <select
                value={item.slug}
                onChange={(e) => select(e.target.value)}
              >
                {items.map((x) => (
                  <option key={x.slug} value={x.slug}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <small>{item.fields}</small>
            <p>
              Primary domain · {item.discipline}
              <br />
              Validation ·{" "}
              {item.profile === "rover" ? "Ground rover" : "Generic"}
            </p>
            <ul aria-label="Included components">
              {item.parts.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div aria-live="polite">
            <h2>{item.name}</h2>
            <p>
              <strong>R1 → R2</strong> · {item.lesson}
            </p>
            <p>
              <strong>Two synthetic trials</strong> · {item.marker}. Open one in
              Experiments, then select the other as the baseline.
            </p>
            <p>{item.limits}</p>
            <button onClick={() => create(item.slug)}>
              Create editable copy
            </button>
            <p>
              Opens R2. Choose R1 in History and run checks to see the original
              fault.
            </p>
          </div>
        </div>
      )}
    </details>
  );
}
