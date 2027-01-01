import { useMemo, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { count, plainIssue } from "../../lib/issueText.js";
import { formatNumber, formatShort, showValue, toNumber } from "../../lib/values.js";

const FIRST_COLUMNS = 20;
const TOP = 3;
const ROLES = {
  primary_key: "ID for each row",
  identifier: "ID",
  date: "Date",
  currency: "Money",
  measure: "Number",
  categorical: "Category",
  free_text: "Text",
  empty: "Empty",
};
const canAverage = (p) => p.type === "number" && (p.role === "measure" || p.role === "currency");

/** Averages of the number columns that measure something. Blank and text cells are skipped. */
function averages(rows, profile) {
  return new Map(
    profile.filter(canAverage).map(({ column }) => {
      const values = rows.map((r) => toNumber(r[column])).filter((v) => v !== null);
      return [column, values.reduce((a, b) => a + b, 0) / values.length];
    })
  );
}

/** Lowest to highest as a line, with the average where it falls: far to one side means a few values are extreme. */
function Range({ min, max, average, column }) {
  if (min === max) return `always ${formatNumber(min, column)}`;
  return (
    <>
      <span className="data-range" aria-hidden="true">
        <i style={{ left: `${((average - min) / (max - min)) * 100}%` }} />
      </span>
      {formatNumber(min, column)} to {formatNumber(max, column)}, average {formatShort(average, column)}
    </>
  );
}

/** The share of the most common values. The pale rest is every other value, and the blanks. */
function TopValues({ values, rowCount }) {
  const top = values.slice(0, TOP);
  return (
    <>
      <span className="data-parts" aria-hidden="true">
        {top.map(({ value, count: n }) => (
          <i key={value} style={{ width: `${(n / rowCount) * 100}%` }} />
        ))}
      </span>
      {top.map(({ value, count: n }, i) => (
        <span key={value}>
          {i > 0 && ", "}
          {showValue(value).slice(0, 60)} <b>{n.toLocaleString("en-US")}</b>
        </span>
      ))}
    </>
  );
}

function Contents({ profile: p, average, rowCount }) {
  if (average !== undefined) return <Range min={p.min} max={p.max} average={average} column={p.column} />;
  if (p.role === "date") return `${p.min} to ${p.max}`;
  if (!p.topValues.length) return "nothing";
  // In a column of unique values the "top" ones appear once or twice, which says nothing.
  if (p.topValues[0].count < 3) return <span className="data-example">such as {showValue(p.topValues[0].value)}</span>;
  return <TopValues values={p.topValues} rowCount={rowCount} />;
}

/** What each column is, what it holds, and its problems. A table on wide screens, one block per column on phones. */
export function Columns({ onOpenIssue }) {
  const { columnProfile, csvData, qualityReport } = useDataDoc();
  const [showAll, setShowAll] = useState(false);
  const averageOf = useMemo(() => averages(csvData, columnProfile), [csvData, columnProfile]);
  const shown = showAll ? columnProfile : columnProfile.slice(0, FIRST_COLUMNS);

  // The roles are spelled out because the phone layout changes display, which drops them in some browsers.
  return (
    <section className="data-section" aria-labelledby="columns-title">
      <h2 id="columns-title">What is in each column</h2>
      <table className="data-columns" role="table" aria-labelledby="columns-title">
        <thead role="rowgroup">
          <tr role="row">
            {["Column", "What it holds", "Different values", "Blank", "Problems"].map((h) => (
              <th key={h} scope="col" role="columnheader">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {shown.map((p) => {
            const issues = qualityReport.issues.filter((i) => i.column === p.column);
            return (
              <tr key={p.column} role="row">
                <th scope="row" role="rowheader">
                  <span className="data-name">{p.column}</span>
                  <small>
                    <b>{ROLES[p.role]}.</b> {p.reason}
                  </small>
                </th>
                <td role="cell" className="data-holds">
                  <Contents profile={p} average={averageOf.get(p.column)} rowCount={csvData.length} />
                </td>
                <td role="cell" data-label="Different values">{p.distinctCount.toLocaleString("en-US")}</td>
                <td role="cell" data-label="Blank">
                  {p.missingCount ? `${p.missingCount.toLocaleString("en-US")} (${p.missingPct || "under 0.1"}%)` : "none"}
                </td>
                <td role="cell" className="data-issues">
                  {issues.length
                    ? issues.map((issue) => (
                        <button key={issue.id} type="button" onClick={() => onOpenIssue(issue.id)}>
                          {plainIssue(issue).title}
                        </button>
                      ))
                    : <span className="data-none">none found</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {shown.length < columnProfile.length && (
        <button type="button" className="link" onClick={() => setShowAll(true)}>
          Show all {columnProfile.length} columns
        </button>
      )}
    </section>
  );
}
