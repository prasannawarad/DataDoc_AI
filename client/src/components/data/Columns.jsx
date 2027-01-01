import { useEffect, useMemo, useRef, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { average, columnLetter, histogram, topNames } from "../../lib/distribution.js";
import { count, inShortRows, plainIssue } from "../../lib/issueText.js";
import { formatNumber, formatShort, showValue } from "../../lib/values.js";

const FIRST_COLUMNS = window.matchMedia?.("(max-width: 600px)").matches ? 6 : 20; // One below the other on a phone.
const MAX_TEXT = 60;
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

/** Bars from the lowest value to the highest, with the ends written under them. Steps with only outliers are red. */
function Spread({ profile: { column, type, min, max }, cells, limits }) {
  const bins = useMemo(() => histogram(cells, type, limits), [cells, type, limits]);
  const isNumber = type === "number";
  const show = (v) => (isNumber ? formatNumber(v, column) : v);
  if (!bins) return <p>Always {show(min)}</p>;
  const most = Math.max(...bins.map((b) => b.count));
  return (
    <>
      <div className="data-spread" aria-hidden="true">
        {bins.map((bin, i) => (
          <i key={i} className={bin.isOdd ? "data-odd" : ""} style={{ "--share": bin.count / most, minHeight: bin.count ? 4 : 0 }} />
        ))}
      </div>
      <p className="data-ends">
        <span>{show(min)}</span>
        <span className="sr"> to </span>
        <span>{show(max)}</span>
      </p>
      {isNumber && <p>Average {formatShort(average(cells), column)}</p>}
    </>
  );
}

/** The most common values with their number of rows. */
function Names({ profile, rowCount }) {
  const { names, others } = topNames(profile, rowCount);
  const most = Math.max(names[0].count, others?.count ?? 0);
  return (
    <ul className="data-names" aria-label="Most common values">
      {names.map(({ value, count: n }) => (
        <li key={value} style={{ "--share": n / most }}>
          <span>{showValue(value).slice(0, MAX_TEXT)}</span> <b>{n.toLocaleString("en-US")}</b>
        </li>
      ))}
      {others && (
        <li className="data-others" style={{ "--share": others.count / most }}>
          <span>{count(others.values, "other value")}</span> <b>{others.count.toLocaleString("en-US")}</b>
        </li>
      )}
    </ul>
  );
}

function Contents({ profile: p, cells, limits }) {
  if (p.role === "date" || canAverage(p)) return <Spread profile={p} cells={cells} limits={limits} />;
  if (!p.topValues.length) return null;
  // In a column of unique values the "top" ones appear once or twice, which says nothing.
  if (p.topValues[0].count < 3) return <p className="data-example">such as <b>{showValue(p.topValues[0].value)}</b></p>;
  return <Names profile={p} rowCount={cells.length} />;
}

function blanks({ missingCount: n, missingPct, endedEarlyCount: short }) {
  if (!n) return "no blanks";
  const which = short === n ? "" : `${short.toLocaleString("en-US")} of them `;
  return `${n.toLocaleString("en-US")} blank (${missingPct || "under 0.1"}%)${short ? `, ${which}in ${inShortRows(short)}` : ""}`;
}

function Column({ profile: p, letter, rows, issues, onOpenIssue }) {
  const cells = useMemo(() => rows.map((r) => r[p.column]), [rows, p.column]);
  const limits = issues.find((i) => i.issue === "outlier")?.rule;
  const isProblem = issues.some((i) => i.severity !== "info");
  return (
    <li className={isProblem ? "data-hot" : ""} tabIndex={-1}>
      <span className="data-letter" aria-hidden="true">{letter}</span>
      <h3 title={p.column}>{p.column}</h3>
      <p className="data-role">
        <b>{ROLES[p.role]}.</b> {p.reason}
      </p>
      <div className="data-holds">
        <Contents profile={p} cells={cells} limits={limits} />
      </div>
      <p className="data-facts">
        {count(p.distinctCount, "different value")}, {blanks(p)}
      </p>
      {issues.map((issue) => (
        <button key={issue.id} type="button" className={`data-issue ${issue.severity === "info" ? "data-issue--info" : ""}`} onClick={() => onOpenIssue(issue.id)}>
          {plainIssue(issue).title}
        </button>
      ))}
    </li>
  );
}

/** What each column is, what it holds, and its problems: one cell per column, lettered like the sheet. */
export function Columns({ onOpenIssue }) {
  const { columnProfile, csvData, qualityReport } = useDataDoc();
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef(null);
  // The button is gone, so the keyboard goes on at the first column it added.
  useEffect(() => {
    if (showAll) listRef.current.children[FIRST_COLUMNS].focus({ preventScroll: true });
  }, [showAll]);
  const shown = showAll ? columnProfile : columnProfile.slice(0, FIRST_COLUMNS);
  return (
    <section className="data-section" aria-labelledby="columns-title">
      <h2 id="columns-title">What is in each column</h2>
      <ul className="data-columns" ref={listRef} aria-labelledby="columns-title">
        {shown.map((p, i) => (
          <Column
            key={p.column}
            profile={p}
            letter={columnLetter(i)}
            rows={csvData}
            issues={qualityReport.issues.filter((issue) => issue.column === p.column)}
            onOpenIssue={onOpenIssue}
          />
        ))}
      </ul>
      {shown.length < columnProfile.length && (
        <button type="button" className="link" onClick={() => setShowAll(true)}>
          Show all {columnProfile.length} columns
        </button>
      )}
    </section>
  );
}
