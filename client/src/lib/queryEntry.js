/** Builds query-history entries, the same way for AI questions, the tour, chips and hand-written SQL. */
import { isMissing, toDate, toNumber } from "./values.js";

const MAX_CHART_ROWS = 50;
let nextId = 1;

const CHART_TYPES = ["bar", "line", "pie", "scatter", "table"];
const text = (v) => (typeof v === "string" ? v : "");

/**
 * The details can come from the AI, so anything with the wrong shape is replaced here, before React sees it.
 * byAi: the AI wrote the SQL. follows: the question this one refines.
 * @returns {{ id, question, sql, explanation, chart_type, chart_config, result, timestamp, byAi, follows }}
 */
export function createEntry({ question, sql, explanation, chart_type, chart_config, result, byAi = false, follows = "" }) {
  const config = { x_column: text(chart_config?.x_column), y_column: text(chart_config?.y_column), title: text(chart_config?.title) };
  let chart = pickChart(result);
  if (chart_type === "table") chart = { chart_type, chart_config: {} };
  // The AI sometimes names a column that isn't in the result; then choose the chart ourselves.
  else if (CHART_TYPES.includes(chart_type) && result.columns.includes(config.x_column) && result.columns.includes(config.y_column)) {
    chart = { chart_type, chart_config: config };
  }
  return {
    id: nextId++,
    question: text(question) || sql,
    sql,
    explanation: text(explanation),
    ...chart,
    result,
    timestamp: new Date().toLocaleTimeString(),
    byAi,
    follows,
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
