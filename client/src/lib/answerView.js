/** How the Ask page shows a result: as big figures, a chart beside its table, or a table first. Pure functions. */
import { quoteIdent, parseSql, someExpr } from "./sqlParser.js";
import { isMissing, toNumber } from "./values.js";

const MAX_FIGURES = 4;
const MAX_FIGURE_CHARS = 24;
const MAX_BESIDE = 3;

/** One row of a few calculated values, such as SELECT AVG(x), MAX(x), reads better as big figures than as a table. */
export function asFigures({ columns, rows }) {
  if (rows.length !== 1 || columns.length > MAX_FIGURES) return null;
  const values = columns.map((c) => rows[0][c]);
  const isCalculated = columns.length === 1 || values.some((v) => typeof v === "number");
  if (!isCalculated || values.some((v) => String(v ?? "").length > MAX_FIGURE_CHARS && typeof v !== "number")) return null;
  return columns.map((column, i) => ({ column, value: isMissing(values[i]) ? null : values[i] }));
}

/**
 * Where the chart goes. A narrow result is about its chart, so they share the screen. In a wide one the rows are the
 * answer, and a chart of two of its columns waits until asked for.
 * @returns {"beside" | "on demand" | null}
 */
export function chartPlace({ chart_type, chart_config, result }) {
  const { x_column, y_column } = chart_config;
  const canDraw = chart_type !== "table" && result.rows.length > 1 && result.columns.includes(x_column) && result.columns.includes(y_column)
    && result.rows.some((r) => toNumber(r[y_column]) !== null);
  if (!canDraw) return null;
  return result.columns.length <= MAX_BESIDE ? "beside" : "on demand";
}

/** For a query that found nothing: the column its first text filter looks in, with a query that lists what is there. */
export function whyNothing(sql) {
  let query;
  try {
    query = parseSql(sql);
  } catch {
    return null;
  }
  if (!query.where || query.join || query.from.table.toLowerCase() !== "data") return null;
  let column = null;
  someExpr(query.where, (node) => {
    const compared = node.t === "cmp" && node.op === "=" && node.r.t === "str" ? node.l : node.t === "like" ? node.l : node.t === "in" ? node.e : null;
    if (compared?.t === "col") column ??= compared.name;
    return false;
  });
  if (column === null) return null;
  const c = quoteIdent(column);
  return { column, sql: `SELECT ${c}, COUNT(*) AS row_count FROM data GROUP BY ${c} ORDER BY row_count DESC` };
}
