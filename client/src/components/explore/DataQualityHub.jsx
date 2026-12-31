import { useState } from "react";

const SEVERITIES = ["high", "medium", "low"];
const LABELS = { high: "High", medium: "Medium", low: "Low" };

// What "Show fix" really returns for each kind of issue. No query changes the data.
const FIX_NOTES = {
  missing: "Your data without the rows where this is blank. The file itself isn't changed.",
  duplicates: "Your data with each repeated row kept once. The file itself isn't changed.",
  type_mismatch: "Your data without the rows that hold text here. The file itself isn't changed.",
  outlier: "Your data without the outliers. Check them first: an unusual value can be right. The file itself isn't changed.",
  inconsistent_categories: "Row counts once case and spaces are ignored. The file itself isn't changed.",
  high_cardinality: "The most repeated values. There may be nothing to fix.",
};

// These queries list values with a count, not rows.
const VIEW_LABELS = { type_mismatch: "Show values", inconsistent_categories: "Show values", mixed_date_order: "Show values", high_cardinality: "Show counts" };
const VIEW_NOTES = { short_rows: "Rows where the last column is blank. That includes the short rows, and any row where it was simply left empty." };

function ScoreRing({ score }) {
  const radius = 28;
  const around = 2 * Math.PI * radius;
  const fill = (score / 100) * around;
  const color = score >= 80 ? "var(--accent)" : score >= 50 ? "var(--warn)" : "var(--danger)";
  return (
    <span className="dd-ring" style={{ color }}>
      <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r={radius} fill="none" stroke="var(--border2)" strokeWidth="5" />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeDasharray={`${fill} ${around - fill}`}
          strokeLinecap="round"
        />
      </svg>
      <span className="dd-ring-score">{score}</span>
    </span>
  );
}

function IssueCard({ issue, onRunQuery }) {
  return (
    <li className={`dd-issue dd-sev--${issue.severity}`}>
      <span className="dd-sev-badge">{LABELS[issue.severity]}</span>
      <div className="dd-issue-text">
        <p>{issue.description}</p>
        {issue.issue === "missing" && <p className="issue-impact">{issue.affectedRows.toLocaleString()} rows</p>}
      </div>
      <div className="dd-issue-actions">
        <button
          type="button"
          className="dd-btn-quiet"
          onClick={() => onRunQuery(issue.viewSql, { question: `Problem: ${issue.description}`, explanation: VIEW_NOTES[issue.issue] })}
        >
          {VIEW_LABELS[issue.issue] ?? "Show rows"}
        </button>
        {issue.sql !== issue.viewSql && (
          <button
            type="button"
            className="dd-btn-quiet dd-btn-quiet--accent"
            onClick={() => onRunQuery(issue.sql, { question: `Fix: ${issue.description}`, explanation: FIX_NOTES[issue.issue] })}
          >
            {issue.issue === "high_cardinality" ? "Show top values" : "Show fix"}
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * Lists the problems runQualityChecks() found.
 * onRunQuery(sql, { question, explanation }) runs a query and opens its result.
 */
export default function DataQualityHub({ qualityReport, onRunQuery }) {
  const [expanded, setExpanded] = useState(true);
  const [filter, setFilter] = useState("all");

  if (!qualityReport) return null;
  const { issues, score, summary } = qualityReport;

  if (!issues.length) {
    return (
      <section className="dd-card">
        <h2 className="dd-card-title">Data quality</h2>
        <p>No problems found. The checks cover blanks, duplicates, outliers, text in number columns, mixed spellings and rows that don't fit the header.</p>
      </section>
    );
  }

  const shown = filter === "all" ? issues : issues.filter((i) => i.severity === filter);

  return (
    <section className="dd-card dd-hub">
      <h2>
        <button type="button" className="dd-hub-head" aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>
          <ScoreRing score={score} />
          <span className="dd-hub-titles">
            <span className="dd-card-title">Data quality</span>
            <span className="dd-hub-sub">
              {summary.total} issue{summary.total === 1 ? "" : "s"} found, score {score} of 100
            </span>
          </span>
          <span aria-hidden="true">{expanded ? "▲" : "▼"}</span>
        </button>
      </h2>

      {expanded && (
        <div className="dd-hub-body">
          <p className="dd-hub-note">The buttons run a query and open its result. Your data is never changed.</p>
          <div className="dd-chips" role="group" aria-label="Filter by severity">
            {["all", ...SEVERITIES.filter((s) => summary[s])].map((key) => (
              <button
                key={key}
                type="button"
                className="dd-suggest-chip"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {key === "all" ? `All (${summary.total})` : `${LABELS[key]} (${summary[key]})`}
              </button>
            ))}
          </div>
          <ul className="dd-issues">
            {shown.map((issue) => (
              <IssueCard key={issue.id} issue={issue} onRunQuery={onRunQuery} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
