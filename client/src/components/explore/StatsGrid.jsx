import { useDataDoc } from "../../context/DataDocContext.jsx";

export function StatsGrid() {
  const { csvData, columns, columnTypes } = useDataDoc();

  return (
    <div className="dd-stats-grid">
      {columns
        .filter((c) => columnTypes[c] === "number")
        .slice(0, 4)
        .map((col) => {
          const vals = csvData.map((r) => Number(r[col])).filter((v) => !isNaN(v));
          const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
          const min = vals.length ? Math.min(...vals) : 0;
          const max = vals.length ? Math.max(...vals) : 0;
          return (
            <div key={col} className="dd-stat-card">
              <div className="dd-stat-label">{col}</div>
              <div className="dd-stat-value">
                {avg.toLocaleString(undefined, { maximumFractionDigits: 1 })}
              </div>
              <div className="dd-stat-meta">
                avg · {min.toLocaleString()} – {max.toLocaleString()}
              </div>
            </div>
          );
        })}
    </div>
  );
}
