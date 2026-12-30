import { useMemo, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { executeQuery } from "../../lib/sqlEngine.js";
import { quoteIdent } from "../../lib/sqlParser.js";
import { ChartRenderer } from "../query/ChartRenderer.jsx";

const MAX_BARS = 30;

/** Average of a number column for each value of another column. */
export function PreviewChart() {
  const { csvData, columns, columnProfile } = useDataDoc();
  const numbers = columnProfile.filter((p) => p.type === "number" && p.role !== "identifier" && p.role !== "primary_key");
  const [x, setX] = useState(() => (columnProfile.find((p) => p.role === "categorical") ?? columnProfile[0]).column);
  const [y, setY] = useState(() => (numbers.find((p) => p.role === "currency") ?? numbers[0])?.column);

  const result = useMemo(() => {
    if (!y) return null;
    const sql = `SELECT ${quoteIdent(x)} AS x, AVG(${quoteIdent(y)}) AS average FROM data GROUP BY ${quoteIdent(x)} ORDER BY COUNT(*) DESC LIMIT ${MAX_BARS}`;
    return executeQuery(csvData, columns, sql);
  }, [csvData, columns, x, y]);
  const config = useMemo(() => ({ x_column: "x", y_column: "average", title: `Average ${y} by ${x}` }), [x, y]);

  if (!result) return null;

  return (
    <section>
      <div className="dd-preview-controls">
        <label>
          Average{" "}
          <select className="dd-select" value={y} onChange={(e) => setY(e.target.value)}>
            {numbers.map((p) => (
              <option key={p.column}>{p.column}</option>
            ))}
          </select>
        </label>
        <label>
          by{" "}
          <select className="dd-select" value={x} onChange={(e) => setX(e.target.value)}>
            {columns.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {result.rows.length === MAX_BARS && <span>The {MAX_BARS} most common values</span>}
      </div>
      <ChartRenderer data={result} chartType="bar" config={config} />
    </section>
  );
}
