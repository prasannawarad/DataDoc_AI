/**
 * Two (or three) views of the same thing. options: [{ value, label, tone }], tone "red" (as written) or "blue" (cleaned).
 * label names the group for screen readers.
 */
export function Switch({ label, options, value, onChange }) {
  return (
    <div className="switch" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={`switch-${o.tone ?? "red"}`} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
