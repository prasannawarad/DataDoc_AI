/**
 * What the pages show for a problem: the result of its query with the marks and the file's row numbers.
 * The queries run in sqlEngine.js and the marks come from the checks' own rules (locateIssue), so neither is
 * worked out a second time here.
 *
 * A table is { rows, columns, rowLines }. A mark is { row, column, type, says, issueId }: row is an index into the
 * rows shown, column is null for a whole row, type is a shape in ink.js.
 */
import { locateIssue, repeatedRows } from "./dataQuality.js";
import { middleValue, plainIssue } from "./issueText.js";
import { executeQuery } from "./sqlEngine.js";
import { isMissing, rowKey } from "./values.js";

/** Rows kept for the screen. */
export const MAX_ROWS = 100;
const MAX_LINES_LISTED = 3;

/** Every mark for these rows, the most important problem first. rows can be the first part of the table. */
export function marksFor(issues, { rows, columns, rowLines, lineWord = linesName(rowLines) }) {
  return issues.flatMap((issue) => {
    const { mark: type, says } = plainIssue(issue);
    const found = locateIssue(issue, rows, columns, rowLines);
    if (!found.columns) {
      const repeats = repeatedRows(rows, columns);
      return found.rows.map((row) => ({ row, column: null, type, says: `same as ${lineWord} ${rowLines[repeats.get(row)]}`, issueId: issue.id }));
    }
    return found.rows.flatMap((row) =>
      found.columns
        .filter((column) => issue.issue !== "extra_cells" || !isMissing(rows[row][column]))
        .map((column) => ({ row, column, type, says, issueId: issue.id }))
    );
  });
}

/** What the numbers beside the rows count. They match a spreadsheet's rows until a blank line or a cell over two lines. */
export const linesName = (rowLines) => (rowLines.at(-1) === rowLines.length + 1 ? "row" : "line");

/** What plainIssue() needs for an exact reason. */
export function issueFacts(issue, table, columnProfile = []) {
  const { issue: kind, column } = issue;
  if (kind === "high_cardinality") return { distinct: columnProfile.find((p) => p.column === column)?.distinctCount };
  if (kind === "missing") return { isNumber: columnProfile.find((p) => p.column === column)?.type === "number" };
  if (kind === "mixed_date_order") return { examples: issue.rule?.example };
  if (!["outlier", "type_mismatch", "leading_zero"].includes(kind)) return {};
  const found = locateIssue(issue, table.rows, table.columns, table.rowLines).rows.map((i) => table.rows[i][column]);
  return {
    examples: [...new Set(found)].slice(0, 2),
    typical: kind === "outlier" ? middleValue(table.rows.map((r) => r[column])) : undefined,
  };
}

/**
 * Runs the issue's query and prepares it for MarkedTable.
 * @returns {{ rows, columns, sourceColumns, total, numbers, marks, names? }}
 *   total: rows before cutting to MAX_ROWS. numbers: a file row number (or a short list of them) for each row, or null
 */
export function viewIssue(issue, table, { cleaned = false } = {}) {
  const result = executeQuery(table.rows, table.columns, cleaned ? issue.sql : issue.viewSql);
  const shown = { ...result, rows: result.rows.slice(0, MAX_ROWS), total: result.rows.length, numbers: null, marks: [] };
  if (cleaned) {
    // The query's names are all in small letters. These are the spellings people know.
    if (issue.issue === "inconsistent_categories") shown.names = usualNames(issue, table, shown);
    return shown;
  }
  if (issue.issue === "duplicates") return unfoldRepeats(issue, table, result);

  const isWholeRows = result.columns.length === table.columns.length && result.columns.every((c, i) => c === table.columns[i]);
  if (isWholeRows) {
    // The engine returns null for the text "null" as well as for an empty cell. The file's own row shows which it was.
    const places = findRows(issue, table, shown.rows);
    shown.rows = shown.rows.map((row, i) => table.rows[places[i]] ?? row);
    shown.numbers = places.map((i) => table.rowLines[i] ?? null);
  } else shown.numbers = listLines(issue, table, shown.rows);
  const marks = isWholeRows || result.columns.includes(issue.column)
    ? marksFor([issue], { rows: shown.rows, columns: result.columns, rowLines: shown.numbers ?? [] })
    : [];
  return { ...shown, marks };
}

/** For the joined spellings: the most common spelling of each, in the order of the rows. */
function usualNames({ column }, { rows }, shown) {
  const keyOf = (v) => String(v ?? "").trim().toLowerCase();
  const counts = new Map();
  for (const row of rows) counts.set(row[column], (counts.get(row[column]) ?? 0) + 1);
  const usual = new Map();
  for (const [name] of [...counts].sort((a, b) => b[1] - a[1])) if (!usual.has(keyOf(name))) usual.set(keyOf(name), name);
  return shown.rows.map((row) => usual.get(row[shown.columns[0]] ?? "") ?? row[shown.columns[0]]);
}

/** The query returns each repeated row once, with a count. People look for the copies, so this puts every copy under its first. */
function unfoldRepeats(issue, table, result) {
  const { rows, columns, rowLines } = table;
  const copies = new Map();
  for (const [repeat, first] of repeatedRows(rows, columns)) {
    if (!copies.has(first)) copies.set(first, [first]);
    copies.get(first).push(repeat);
  }
  const byKey = new Map([...copies].map(([first, all]) => [rowKey(columns.map((c) => rows[first][c])), all]));
  const indexes = result.rows.slice(0, MAX_ROWS).flatMap((group) => byKey.get(rowKey(columns.map((c) => group[c]))) ?? []).slice(0, MAX_ROWS);
  const shown = { rows: indexes.map((i) => rows[i]), columns, rowLines: indexes.map((i) => rowLines[i]), lineWord: linesName(rowLines) };
  return {
    rows: shown.rows,
    columns,
    sourceColumns: {},
    total: copies.size + issue.affectedRows,
    numbers: shown.rowLines,
    marks: marksFor([issue], shown),
  };
}

/** The query's rows carry no position, so look each one up by its cells. Equal rows are taken in file order. Returns row indexes. */
function findRows(issue, { rows, columns, rowLines }, shown) {
  const keyOf = (row) => rowKey(columns.map((c) => row[c]));
  const wanted = new Map();
  shown.forEach((row, i) => {
    const key = keyOf(row);
    if (!wanted.has(key)) wanted.set(key, []);
    wanted.get(key).push(i);
  });
  // A short row and a row with a blank cell look the same, so the queries for both return both.
  const blank = { short_rows: issue.rule?.columns?.[0], missing: issue.column }[issue.issue];
  const candidates = blank
    ? rows.flatMap((row, i) => (isMissing(row[blank]) ? [i] : []))
    : locateIssue(issue, rows, columns, rowLines).rows;
  const places = shown.map(() => null);
  let left = shown.length;
  for (const i of candidates) {
    if (!left) break;
    const place = wanted.get(keyOf(rows[i]))?.shift();
    if (place === undefined) continue;
    places[place] = i;
    left--;
  }
  return places;
}

/** For a list of values: the first few rows that hold each marked one, as "57, 122". */
function listLines(issue, { rows, columns, rowLines }, shown) {
  if (!shown.length || !(issue.column in shown[0])) return null;
  const lines = new Map();
  for (const i of locateIssue(issue, rows, columns, rowLines).rows) {
    const value = rows[i][issue.column];
    if (!lines.has(value)) lines.set(value, []);
    lines.get(value).push(rowLines[i]);
  }
  return shown.map((row) => {
    const all = lines.get(row[issue.column]);
    if (!all) return null;
    return all.slice(0, MAX_LINES_LISTED).join(", ") + (all.length > MAX_LINES_LISTED ? ` +${(all.length - MAX_LINES_LISTED).toLocaleString("en-US")}` : "");
  });
}
