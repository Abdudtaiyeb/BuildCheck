// Small shared outline icons. Visible labels carry the meaning.
const paths = {
  logo: "M3 7 12 2l9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7 5l9 5",
  design: "M2 4h7v7H2z M15 13h7v7h-7z M9 7h9v6 M5 11v6h10",
  checks: "M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12l3 3 5-6",
  experiments: "M2 18h20 M3 12h4l3-8 4 13 3-8 2 3h3",
  history: "M3 5v5h5 M3 10a9 9 0 1 1 2 8 M12 7v6l4 2",
  save: "M3 3h14l4 4v14H3z M7 3v6h9V3 M7 21v-8h10v8",
  bolt: "M14 2 4 14h7l-1 8 10-13h-8z",
  chip: "M6 6h12v12H6z M9 9h6v6H9z M9 2v4 M15 2v4 M9 18v4 M15 18v4 M2 9h4 M2 15h4 M18 9h4 M18 15h4",
  wheel:
    "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M3 12h6 M15 12h6 M12 3v6 M12 15v6",
  folder: "M2 5h7l2 3h11v12H2z",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Rover() {
  return (
    <svg
      className="rover"
      viewBox="0 0 400 175"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g strokeDasharray="4 5" opacity=".5">
        <path d="M17 124H379M57 16v147M333 16v147M28 46h342" />
      </g>
      <path d="M58 151h275m-270-5-5 5 5 5m265-10 5 5-5 5" />
      <path d="M91 92h200l19-27H124z" fill="#235d61" />
      <path d="M91 92v23h199l20-24V65l-19 27v23" fill="#19444d" />
      <path
        d="M154 78V42h82v36zm0-36 18-14h81l-17 14m17-14v35l-17 15"
        fill="#227068"
      />
      <path d="M177 60h15l5-10 7 19 5-9h14m38 8V30h32v18h-32M270 18v12" />
      {[115, 261].map((x) => (
        <g key={x} transform={"translate(" + x + " 110)"}>
          <circle r="31" fill="#113640" />
          <circle r="23" strokeWidth="5" strokeDasharray="4 5" />
          <circle r="12" fill="#44968b" />
          <circle r="4" />
        </g>
      ))}
      <g stroke="#ffc56a">
        <path d="M297 38h44l16-17M193 98v24h18" />
        <circle cx="359" cy="19" r="4" />
        <circle cx="215" cy="122" r="4" />
      </g>
    </svg>
  );
}
