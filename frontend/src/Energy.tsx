type Fields = Record<string, number | null>;
export type Battery = { phases: Fields[] } & Record<string, unknown>;
const specs = {
  capacity_wh: "Usable capacity (Wh)",
  initial_wh: "Initial (Wh)",
  reserve_wh: "Reserve (Wh)",
  charge_limit_w: "Charge limit (W)",
  discharge_limit_w: "Discharge limit (W)",
  charge_efficiency: "Charge efficiency (0–1)",
  discharge_efficiency: "Discharge efficiency (0–1)",
};
function Inputs({
  labels,
  values,
  update,
}: {
  labels: Record<string, string>;
  values: Record<string, unknown>;
  update: (v: Fields) => void;
}) {
  return (
    <div className="energy">
      {Object.entries(labels).map(([k, name]) => (
        <label key={k}>
          {name}
          <input
            type="number"
            step="any"
            min="0"
            value={String(values[k] ?? "")}
            onChange={(e) =>
              update({
                [k]: e.target.value === "" ? null : Number(e.target.value),
              })
            }
          />
        </label>
      ))}
    </div>
  );
}
export function Energy({
  plan,
  save,
}: {
  plan?: Battery | null;
  save: (v: Battery | null) => void;
}) {
  return (
    <details>
      <summary>Battery and power phases</summary>
      <p>
        Enter total bus load and delivered generation. Use 0 for no generation.
        Limits refer to stored power. Empty values stay unknown.
      </p>
      {!plan ? (
        <button onClick={() => save({ phases: [{}] })}>Add battery</button>
      ) : (
        <>
          <Inputs
            labels={specs}
            values={plan}
            update={(v) => save({ ...plan, ...v })}
          />
          {plan.phases.map((p, i) => (
            <div key={i}>
              <strong>Phase {i + 1}</strong>
              <Inputs
                labels={{
                  seconds: "Duration (s)",
                  load_w: "Load (W)",
                  generation_w: "Generation (W)",
                }}
                values={p}
                update={(v) =>
                  save({
                    ...plan,
                    phases: plan.phases.map((q) =>
                      q === p ? { ...p, ...v } : q,
                    ),
                  })
                }
              />
              <button
                className="link"
                onClick={() =>
                  save({ ...plan, phases: plan.phases.filter((q) => q !== p) })
                }
              >
                Remove phase {i + 1}
              </button>
            </div>
          ))}
          <button
            disabled={plan.phases.length >= 32}
            onClick={() => save({ ...plan, phases: [...plan.phases, {}] })}
          >
            Add phase
          </button>
          <button className="link" onClick={() => save(null)}>
            Clear power plan
          </button>
        </>
      )}
    </details>
  );
}
