export type Choices = {
  disciplines: string[];
  types: { id: string; label: string; discipline: string; profile: string }[];
};
export type Labels = {
  discipline?: string;
  project_type?: string;
  domain: string;
};

export function labelText(p: Labels, choices: Choices) {
  const kind = choices.types.find((t) => t.id === p.project_type);
  return [
    p.discipline ?? "General",
    kind?.label ?? "General / custom",
    p.domain === "rover" ? "Ground rover" : "Generic",
  ].join(" · ");
}
export function Classification({
  options,
  values,
  change,
  filter = false,
}: {
  options: Choices;
  values: Required<Labels>;
  change: (next: Required<Labels>) => void;
  filter?: boolean;
}) {
  const prefix = filter ? "Filter by " : "";
  return (
    <>
      <label>
        {prefix}Project type
        <select
          value={values.project_type}
          onChange={(e) => {
            const project_type = e.target.value;
            const preset = options.types.find((t) => t.id === project_type);
            change(
              !filter && preset
                ? {
                    project_type,
                    discipline: preset.discipline,
                    domain: preset.profile,
                  }
                : { ...values, project_type },
            );
          }}
        >
          {filter && <option value="">All types</option>}
          {options.types.map((t) => (
            <option value={t.id} key={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        {prefix}Domain
        <select
          value={values.discipline}
          onChange={(e) => change({ ...values, discipline: e.target.value })}
        >
          {filter && <option value="">All domains</option>}
          {options.disciplines.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label>
        {prefix}Validation profile
        <select
          value={values.domain}
          onChange={(e) => change({ ...values, domain: e.target.value })}
        >
          {filter && <option value="all">All profiles</option>}
          <option value="generic">Generic</option>
          <option value="rover">Ground rover</option>
        </select>
      </label>
      {!filter && (
        <p className="profileHint">
          Type suggests a domain and profile. You can change both.{" "}
          {values.domain === "rover"
            ? "Ground rover adds wheel speed and steady torque estimates."
            : "Generic uses wiring, mass, budget and energy checks."}{" "}
          No specialty simulation or physical approval.
        </p>
      )}
    </>
  );
}
