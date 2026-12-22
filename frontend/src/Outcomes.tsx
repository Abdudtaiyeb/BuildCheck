import { useState, useEffect } from "react";
import { request } from "./api";
import type { Run, Endpoint } from "./Findings";

type Finding = Run["findings"][number];
export type Jump = (run: Run, end: Endpoint) => void;
function align(runs: (Run | null)[]) {
  const groups = new Map<string, [Finding[], Finding[]]>();
  runs.forEach((run, column) =>
    run?.findings.forEach((f, index) => {
      const links = f.links?.map((e) => [e.node, e.port]);
      const global = [
        "budget",
        "mass",
        "rolling",
        "speed",
        "battery",
        "graph",
      ].includes(f.rule);
      // Never pair legacy or capability findings by prose or array position.
      const key = JSON.stringify([
        f.rule,
        links?.length ? links : global ? null : [column, index],
      ]);
      if (!groups.has(key)) groups.set(key, [[], []]);
      groups.get(key)![column].push(f);
    }),
  );
  return Array.from(groups);
}
export function Outcomes({
  ids,
  labels,
  jump,
  dirty,
}: {
  ids: string[];
  labels: string[];
  jump: Jump;
  dirty: boolean;
}) {
  const [runs, set] = useState<(Run | null)[]>();
  const [error, warn] = useState(false);
  const [left, right] = ids;
  useEffect(() => {
    let live = true;
    Promise.all(
      [left, right].map(async (id) => {
        const r = await request("revisions/" + id + "/latest-check");
        if (r && r.revision_id !== id) throw Error("Mismatched revision");
        return r;
      }),
    )
      .then((data) => {
        if (live) set(data);
      })
      .catch(() => {
        if (live) warn(true);
      });
    return () => {
      live = false;
    };
  }, [left, right]);
  if (error)
    return (
      <p role="alert">Saved checks unavailable. Reopen History to retry.</p>
    );
  if (!runs) return <p role="status">Loading saved checks…</p>;
  return (
    <section className="outcomes">
      <h3>Latest saved checks</h3>
      <p>
        Compare the same rule and port IDs. Unmatched evidence stays separate.
        Links open the indicated saved design.
      </p>
      {dirty && <p role="status">Save your draft to enable links.</p>}
      {runs[0] && runs[1] && runs[0].engine !== runs[1].engine && (
        <strong>Different engines · Results may not be comparable</strong>
      )}
      <table>
        <thead>
          <tr>
            {runs.map((run, i) => (
              <th key={ids[i]}>
                {labels[i]} · {run ? "Engine " + run.engine : "Unchecked"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {align(runs).map(([key, pair]) => (
            <tr key={key}>
              {pair.map((items, i) => (
                <td key={ids[i]}>
                  {!items.length &&
                    (runs[i] ? "No matched finding" : "Unchecked")}
                  {items.map((f, j) => (
                    <div key={j}>
                      <strong data-status={f.status}>
                        {f.status.replaceAll("_", " ")}
                      </strong>{" "}
                      · {f.rule}{" "}
                      {f.rule_version ? "v" + f.rule_version : "(legacy)"}
                      <details>
                        <summary>Evidence</summary>
                        {f.evidence}
                      </details>
                      {f.links?.map((e) => (
                        <button
                          disabled={dirty}
                          key={JSON.stringify(e)}
                          onClick={() => jump(runs[i]!, e)}
                        >
                          {labels[i]} · {e.node} / {e.port}
                        </button>
                      ))}
                    </div>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
