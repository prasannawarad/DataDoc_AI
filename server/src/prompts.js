/**
 * Builds every Gemini prompt from structured input. The browser can't send a prompt of its own, which
 * limits misuse of this API as a general Gemini proxy. That protects the quota; it is not a login.
 * No dependencies, because the Netlify function bundles this file too.
 */

const MAX = { question: 1000, tables: 2, columns: 60, name: 200, samples: 3, sample: 40, rows: 5, cell: 80, issues: 20, description: 300 };
const TOP_ISSUES = 3;

/** The request has the wrong shape. The message is safe to send back. */
export class InputError extends Error {}

function need(condition, message) {
  if (!condition) throw new InputError(message);
}
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const cut = (v, max) => String(v ?? "").replace(/\s+/g, " ").slice(0, max);
const count = (v) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);

function describeTable(table) {
  need(isObject(table) && typeof table.name === "string" && Array.isArray(table.columns) && table.columns.length, "Each table needs a name and columns.");
  const columns = table.columns.slice(0, MAX.columns).map((c) => {
    need(isObject(c) && typeof c.name === "string", "Each column needs a name.");
    const samples = (Array.isArray(c.samples) ? c.samples : []).slice(0, MAX.samples).map((s) => cut(s, MAX.sample));
    const type = ["number", "date", "string"].includes(c.type) ? c.type : "string";
    return `  - ${cut(c.name, MAX.name)} (${type}, ${count(c.uniqueCount)} unique values, e.g.: ${samples.join(", ")})`;
  });
  const total = Math.max(count(table.columnCount), table.columns.length); // The browser leaves out the rest of a wide table.
  const left = total - columns.length;
  return `Table: ${cut(table.name, MAX.name)} with ${count(table.rowCount)} rows and ${total} columns:\n${columns.join("\n")}${left > 0 ? `\n  - and ${left} more` : ""}`;
}

/** The rules describe exactly what client/src/lib/sqlParser.js accepts. Change them together. */
function queryPrompt({ question, tables }) {
  need(typeof question === "string" && question.trim(), "Type a question first.");
  need(question.length <= MAX.question, "The question is too long. Keep it under 1,000 characters.");
  need(Array.isArray(tables) && tables.length >= 1 && tables.length <= MAX.tables, "Send one or two tables.");
  const schema = tables.map(describeTable).join("\n\n");
  const second = tables[1] && cut(tables[1].name, MAX.name);
  const tableRule = second
    ? `- Tables: data and ${second}. To combine them use one: FROM data INNER JOIN ${second} ON data.column = ${second}.column. Put the table name before every column. Join only if the question needs both`
    : `- The only table is "data". Do not use JOIN`;
  return `You are a SQL expert. Given this dataset schema:
${schema}

The user asks: ${JSON.stringify(question.trim())}

Generate one SQL SELECT query that answers this question. It runs in a small SQL engine that supports only what is listed here.
Rules:
${tableRule}
- Use only columns that exist in the schema, written exactly as shown, including any double quotes
- Clauses, in this order: SELECT [DISTINCT], FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, OFFSET
- Conditions: = != < > <= >=, LIKE with % and _, IN (list), BETWEEN, IS NULL, IS NOT NULL, combined with AND, OR, NOT and parentheses
- Aggregates: COUNT, SUM, AVG, MIN, MAX, including COUNT(DISTINCT column). Arithmetic: + - * /
- Functions: LOWER(x), UPPER(x), TRIM(x), ABS(x), ROUND(x, digits), TYPEOF(x) giving 'number', 'text' or 'missing', and DATE_TRUNC('day' | 'week' | 'month' | 'quarter' | 'year', date_column)
- Every selected column that is not inside an aggregate must be in GROUP BY
- Text and dates go in single quotes. Write dates as 'YYYY-MM-DD'. Text comparison ignores case
- Not supported: CASE, subqueries, WITH, UNION, window functions, LEFT/RIGHT/FULL JOIN, any other function
- Give calculated columns a short name with AS
- Keep it simple and correct

Also determine the best visualization type for the results. In chart_config, write result column names without double quotes.

Return ONLY valid JSON. No markdown. No explanation.
{
  "sql": "SELECT ...",
  "explanation": "Brief explanation of what this query does",
  "chart_type": "bar" | "line" | "pie" | "scatter" | "table",
  "chart_config": {
    "x_column": "result column name for x-axis",
    "y_column": "result column name for y-axis or values",
    "title": "Chart title"
  }
}`;
}

/** One request covers the summary and the advice, because the free limit counts requests. */
function insightsPrompt({ table, sampleRows, quality }) {
  const schema = describeTable(table);
  need(Array.isArray(sampleRows) && sampleRows.every(Array.isArray), "sampleRows must be a list of rows.");
  need(isObject(quality) && Array.isArray(quality.issues) && quality.issues.every(isObject), "quality needs a list of issues.");
  const rows = sampleRows.slice(0, MAX.rows).map((row) => JSON.stringify(row.slice(0, MAX.columns).map((cell) => cut(cell, MAX.cell))));
  const issues = quality.issues
    .slice(0, MAX.issues)
    .map((issue, i) => `${i + 1}. [${cut(issue.severity, 10)}] ${cut(issue.description, MAX.description)}`);
  const adviceCount = Math.min(TOP_ISSUES, issues.length);
  return `You are a senior data analyst. Describe this dataset and its quality problems for someone about to analyze it.
Dataset schema:
${schema}
First rows, cells in column order and possibly cut short:
${rows.join("\n")}
Quality score: ${count(quality.score)} of 100. Issues found by the app, most important first:
${issues.join("\n") || "none"}

You only see a few rows, so don't state totals or trends you can't know.
Return ONLY valid JSON. Plain text in every string: no HTML, no markdown, no numbering.
{
  "summary": "2-3 sentences on what the data holds and its main quality problems",
  "key_stats": [{ "icon": "📊", "label": "Rows", "value": "8" }],
  "findings": ["One sentence about the data"],
  "suggested_queries": ["A question in plain English, never SQL, that one query could answer"],
  "issue_advice": [${adviceCount ? `one entry for each of issues 1 to ${adviceCount}: { "issue": 1, "explanation": "Why it matters", "steps": ["What to do first", "Then"] }` : ""}]
}`;
}

const KINDS = {
  query: { build: queryPrompt, temperature: 0.3 },
  insights: { build: insightsPrompt, temperature: 0.5 },
};

/** kind is "query" or "insights". Throws InputError if the input has the wrong shape. */
export function buildPrompt(kind, input) {
  need(isObject(input), "Send a JSON object.");
  return KINDS[kind].build(input);
}
export const temperatureFor = (kind) => KINDS[kind].temperature;
