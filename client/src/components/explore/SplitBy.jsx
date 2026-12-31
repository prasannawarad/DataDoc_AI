const CHOICES = [[",", "comma"], [";", "semicolon"], ["\t", "tab"], ["|", "pipe"]];

/** Which character separates the cells. Choosing another one reads the same file again. */
export function SplitBy({ delimiter, onChange, disabled, label = "Split by" }) {
  const isListed = CHOICES.some(([mark]) => mark === delimiter);
  return (
    <label className="dd-split-by">
      {label}
      <select className="dd-select" aria-label={label} value={delimiter} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {!isListed && <option value={delimiter}>{delimiter}</option>}
        {CHOICES.map(([mark, name]) => (
          <option key={mark} value={mark}>{name}</option>
        ))}
      </select>
    </label>
  );
}
