/** Builds query-history entries, the same way for AI questions, the tour, chips and hand-written SQL. */
import { isMissing, toDate, toNumber } from "./values.js";

const MAX_CHART_ROWS = 50;
let nextId = 1;

/**
 * @returns {{ id, question, sql, explanation, chart_type, chart_config, result, timestamp }}
 */
export function createEntry({ question, sql, explanation, chart_type, chart_config, result }) {
  // The AI sometimes names a column that isn't in the result; then choose the chart ourselves.
  const usable = chart_type === "table" || [chart_config?.x_column, chart_config?.y_column].every((c) => result.columns.includes(c));
  const chart = chart_type && usable ? { chart_type, chart_config: chart_config ?? {} } : pickChart(result);
  return {
    id: nextId++,
    question: question || sql,
    sql,
    explanation: explanation || "",
    ...chart,
    result,
    timestamp: new Date().toLocaleTimeString(),
  };
}

/** First column across, first number column up. A line if the first column is dates. */
export function pickChart({ columns, rows }) {
  const table = { chart_type: "table", chart_config: {} };
  if (rows.length < 2 || rows.length > MAX_CHART_ROWS) return table;
  const all = (column, read) => rows.some((r) => !isMissing(r[column])) && rows.every((r) => isMissing(r[column]) || read(r[column]) !== null);
  const [x, ...others] = columns;
  const y = others.find((c) => all(c, toNumber));
  if (!y) return table;
  return {
    chart_type: all(x, toDate) ? "line" : "bar",
    chart_config: { x_column: x, y_column: y, title: `${y} by ${x}` },
  };
}

/** True for "SELECT ... FROM <a known table>", so SQL typed in the question box skips the AI. */
export function looksLikeSql(text, tableNames) {
  const from = /^\s*select\b[\s\S]*?\bfrom\s+["`]?(\w+)/i.exec(text);
  return Boolean(from) && tableNames.some((name) => name.toLowerCase() === from[1].toLowerCase());
}
