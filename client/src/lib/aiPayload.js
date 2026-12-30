/**
 * What the AI features send to the server, which turns it into a prompt (server/src/prompts.js).
 * The pages tell people what leaves the browser, so change that text (SENDS below) with this file.
 */
import { isMissing } from "./values.js";
import { quoteIdent } from "./sqlParser.js";

const SAMPLES = 3;
const SAMPLE_CHARS = 40;
const ROWS = 5;
const CELL_CHARS = 80;
const MAX_ISSUES = 20;

export const SENDS = {
  query: `your question, plus column names and up to ${SAMPLES} example values per column`,
  insights: `the column names with up to ${SAMPLES} example values each, the first ${ROWS} rows (cells cut to ${CELL_CHARS} characters) and the quality results`,
};

function describeTable({ name, rows, columns, columnTypes }) {
  return {
    name: quoteIdent(name),
    rowCount: rows.length,
    columns: columns.map((column) => {
      const values = new Set(rows.map((r) => r[column]).filter((v) => !isMissing(v)));
      const samples = [...values].slice(0, SAMPLES).map((v) => v.slice(0, SAMPLE_CHARS));
      return { name: quoteIdent(column), type: columnTypes[column], uniqueCount: values.size, samples };
    }),
  };
}

export const queryPayload = (question, tables) => ({ question, tables: tables.map(describeTable) });

export const insightsPayload = (table, { score, rankedIssues }) => ({
  table: describeTable(table),
  sampleRows: table.rows.slice(0, ROWS).map((r) => table.columns.map((c) => r[c].slice(0, CELL_CHARS))),
  quality: { score, issues: rankedIssues.slice(0, MAX_ISSUES).map(({ severity, description }) => ({ severity, description })) },
});
