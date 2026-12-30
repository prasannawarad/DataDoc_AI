import { useDataDoc } from "../../context/DataDocContext.jsx";
import { toNumber } from "../../lib/values.js";

/** Averages of the first four real number columns (not IDs). Blank and text cells are skipped. */
export function StatsGrid() {
  const { csvData, columnProfile } = useDataDoc();
  const numbers = columnProfile
    .filter((p) => p.type === "number" && (p.role === "measure" || p.role === "currency"))
    .slice(0, 4);
  if (!numbers.length) return null;

  return (
    <div className="dd-stats-grid">
      {numbers.map(({ column, min, max }) => {
        const values = csvData.map((r) => toNumber(r[column])).filter((v) => v !== null);
        const average = values.reduce((a, b) => a + b, 0) / values.length;
        return (
          <div key={column} className="dd-stat-card">
            <div className="dd-stat-label">{column}</div>
            <div className="dd-stat-value">{average.toLocaleString(undefined, { maximumFractionDigits: 1 })}</div>
            <div className="dd-stat-meta">
              average · {min.toLocaleString()} to {max.toLocaleString()}
            </div>
          </div>
        );
      })}
    </div>
  );
}
