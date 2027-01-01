/**
 * What the AI features send to the server, which turns it into a prompt (server/src/prompts.js).
 * The pages tell people what leaves the browser, so change that text (SENDS below) with this file.
 */
import { isMissing } from "./values.js";
import { quoteIdent } from "./sqlParser.js";

const MAX_COLUMNS = 60; // The server uses no more (server/src/prompts.js).
const SAMPLES = 3;
const SAMPLE_CHARS = 40;
const ROWS = 5;
const CELL_CHARS = 80;
const MAX_ISSUES = 20;

export const SENDS = {
  query: `your question, the number of rows and columns, and for the first ${MAX_COLUMNS} columns the name, type, number of different values and up to ${SAMPLES} examples`,
  insights: `the number of rows and columns; for the first ${MAX_COLUMNS} columns the name, type, number of different values and up to ${SAMPLES} examples; the first ${ROWS} rows (cells cut to ${CELL_CHARS} characters); and the grade and the problems found, which can quote a few cells`,
};

function describeTable({ name, rows, columns, columnTypes }) {
  return {
    name: quoteIdent(name),
    rowCount: rows.length,
    columnCount: columns.length,
    columns: columns.slice(0, MAX_COLUMNS).map((column) => {
      const values = new Set(rows.map((r) => r[column]).filter((v) => !isMissing(v)));
      const samples = [...values].slice(0, SAMPLES).map((v) => v.slice(0, SAMPLE_CHARS));
      return { name: quoteIdent(column), type: columnTypes[column], uniqueCount: values.size, samples };
    }),
  };
}

/** The problems a summary may mention: not those in the columns it leaves out. */
export const sendableIssues = (issues, columns) => {
  const sent = new Set(columns.slice(0, MAX_COLUMNS));
  return issues.filter(({ column }) => column === "*" || sent.has(column));
};

export const queryPayload = (question, tables) => ({ question, tables: tables.map(describeTable) });

export const insightsPayload = (table, { score, rankedIssues }) => ({
  table: describeTable(table),
  sampleRows: table.rows.slice(0, ROWS).map((r) => table.columns.slice(0, MAX_COLUMNS).map((c) => r[c].slice(0, CELL_CHARS))),
  quality: { score, issues: rankedIssues.slice(0, MAX_ISSUES).map(({ severity, description }) => ({ severity, description })) },
});
