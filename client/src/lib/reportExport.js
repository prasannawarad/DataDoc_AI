/**
 * reportExport.js — DataDoc AI Report Generator
 * Exports a full analysis session as a downloadable Markdown file.
 *
 * Usage:
 *   import { exportReport } from '../lib/reportExport';
 *   exportReport({ columns, columnTypes, qualityReport, queryHistory, insights });
 */

/**
 * Build a Markdown string from session data.
 * @param {Object} session
 *   columns       {Array<string>}
 *   columnTypes   {Object} - { col: 'number'|'string'|'date' }
 *   qualityReport {Object} - { issues, score, summary }
 *   queryHistory  {Array}  - [{ question, sql, ... }]
 *   insights      {string|Object} - AI insights output (string preferred)
 *
 * Back-compat:
 *   If callers pass `schema` (old shape), we derive `columns`/`columnTypes` from it.
 */
export function generateMarkdownReport(session) {
  const {
    columns: directColumns,
    columnTypes: directColumnTypes,
    schema,
    qualityReport,
    queryHistory,
    insights,
  } = session || {};

  const columns =
    directColumns ||
    (schema?.columns ? schema.columns.map((c) => c.name) : []) ||
    [];
  const columnTypes =
    directColumnTypes ||
    (schema?.columns
      ? Object.fromEntries(schema.columns.map((c) => [c.name, c.type]))
      : {}) ||
    {};

  const { issues = [], score = 100, summary = {} } = qualityReport || {};

  const md = [];
  md.push(`# Data Report`, ``);

  md.push(`## Schema`);
  if (columns.length) {
    columns.forEach((c) => {
      md.push(`- ${c}: ${columnTypes?.[c] ?? "unknown"}`);
    });
  } else {
    md.push(`- (no schema available)`);
  }
  md.push(``);

  md.push(`## Data Quality Issues`);
  if (issues.length) {
    issues.forEach((i) => {
      md.push(`- ${i.severity}: ${i.issue} (${i.column})`);
    });
  } else {
    md.push(`- none`);
  }
  md.push(``);

  md.push(`## Queries`);
  if (queryHistory?.length) {
    queryHistory.forEach((q) => {
      md.push(`- ${q.question || "(question)"}`);
      md.push(``);
      md.push("```sql");
      md.push(q.sql || "-- SQL not available");
      md.push("```");
      md.push(``);
    });
  } else {
    md.push(`- (no queries)`);
    md.push(``);
  }

  md.push(`## Insights`);
  if (typeof insights === "string" && insights.trim()) {
    md.push(insights.trim(), ``);
  } else if (insights) {
    md.push(JSON.stringify(insights, null, 2), ``);
  } else {
    md.push(`- (no insights)`, ``);
  }

  // Keep quality score + summary available without forcing format.
  md.push(
    `---`,
    ``,
    `Quality score: ${Math.max(0, Math.min(100, Number(score) || 0))}/100`,
    `Summary: total=${summary.total ?? issues.length}, high=${summary.high ?? 0}, medium=${summary.medium ?? 0}, low=${summary.low ?? 0}`,
    ``
  );

  return md.join("\n");
}

/**
 * Trigger a browser download of the report as a .md file.
 */
export function downloadMarkdownReport(content) {
  const blob = new Blob([content], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = "report.md";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * One-call helper: generate + download.
 * Call this directly from your Export button onClick.
 */
export function exportReport(session) {
  const markdown = generateMarkdownReport(session);
  downloadMarkdownReport(markdown);
  return markdown;
}
