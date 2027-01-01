import { useMemo, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { plainIssue } from "../../lib/issueText.js";
import { executeQuery } from "../../lib/sqlEngine.js";
import { quoteIdent } from "../../lib/sqlParser.js";
import { Chart } from "../common/Chart.jsx";

const MAX_BARS = 30;

/** Average of a number column for each value of another column. It runs its own query, which isn't part of the history. */
export function Averages({ onRunQuery, onOpenIssue }) {
  const { csvData, columns, columnProfile, qualityReport } = useDataDoc();
  const numbers = columnProfile.filter((p) => p.type === "number" && (p.role === "measure" || p.role === "currency"));
  const [y, setY] = useState(() => (numbers.find((p) => p.role === "currency") ?? numbers[0])?.column);
  const [chosenX, setX] = useState(null);
  const groups = columnProfile.filter((p) => p.column !== y && p.distinctCount > 0);
  // Without a choice: a category, or else the column with the fewest different values.
  const x = (
    groups.find((p) => p.column === chosenX) ??
    groups.find((p) => p.role === "categorical") ??
    [...groups].sort((a, b) => a.distinctCount - b.distinctCount)[0]
  )?.column;
  const group = columnProfile.find((p) => p.column === x);

  const sql = y && x && `SELECT ${quoteIdent(x)}, AVG(${quoteIdent(y)}) AS average FROM data GROUP BY ${quoteIdent(x)} ORDER BY AVG(${quoteIdent(y)}) DESC LIMIT ${MAX_BARS}`;
  const result = useMemo(() => sql && executeQuery(csvData, columns, sql), [csvData, columns, sql]);
  const title = `Average ${y} by ${x}`;
  const config = useMemo(() => ({ x_column: result?.columns[0], y_column: result?.columns[1], title }), [result, title]);
  if (!result) return null;
  const outliers = qualityReport.issues.find((i) => i.issue === "outlier" && i.column === y);

  return (
    <section className="data-section data-averages" aria-labelledby="averages-title">
      <div>
        <h2 id="averages-title">Compare averages</h2>
        <div className="data-choose">
          <label>
            Average{" "}
            <select className="select" value={y} onChange={(e) => setY(e.target.value)}>
              {numbers.map((p) => (
                <option key={p.column}>{p.column}</option>
              ))}
            </select>
          </label>
          <label>
            by{" "}
            <select className="select" value={x} onChange={(e) => setX(e.target.value)}>
              {groups.map((p) => (
                <option key={p.column}>{p.column}</option>
              ))}
            </select>
          </label>
        </div>
        {outliers && (
          <p className="data-warning">
            <button type="button" className="link" onClick={() => onOpenIssue(outliers.id)}>
              {plainIssue(outliers).title}
            </button>
            {" "}
            That can pull an average far up or down, so have a look first.
          </p>
        )}
        <p className="data-under">
          {group.distinctCount + (group.missingCount ? 1 : 0) > MAX_BARS && <span>These are the {MAX_BARS} highest. </span>}
          <button type="button" className="link" onClick={() => onRunQuery(sql, { question: title, explanation: "The highest average first." })}>
            Open it in Ask, with the SQL
          </button>
        </p>
      </div>
      <Chart key={sql} data={result} type="bar" config={config} />
    </section>
  );
}
