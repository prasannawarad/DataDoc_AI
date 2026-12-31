import { useDataDoc } from "../../context/DataDocContext.jsx";

/** One-click follow-ups for the result on screen. They are made by rules, not AI. */
export function RefinementChips() {
  const { refinements, runSql } = useDataDoc();
  if (!refinements.length) return null;
  return (
    <div className="dd-chips" role="group" aria-label="Refine this result">
      <span className="dd-chips-label">Refine</span>
      {refinements.map((chip) => (
        <button
          key={chip.label}
          type="button"
          className="dd-suggest-chip"
          onClick={() => runSql(chip.sql, { question: chip.label })}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}
