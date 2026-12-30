/** Prompt templates for Gemini. */
import { AGGREGATES } from "./sqlParser.js";

// Prompt templates only. All Gemini network calls must go through the server proxy.

/**
 * The rules below describe exactly what sqlParser.js accepts. Change them together.
 * @param secondTable optional { name, schemaDesc }
 */
export function buildNlToSqlPrompt(schemaDesc, nlQueryTrimmed, secondTable = null) {
  const tables = secondTable
    ? `- Tables: data and ${secondTable.name}. To combine them use one: FROM data INNER JOIN ${secondTable.name} ON data.column = ${secondTable.name}.column. Put the table name before every column. Join only if the question needs both`
    : `- The only table is "data". Do not use JOIN`;
  return `You are a SQL expert. Given this dataset schema:
${schemaDesc}
${secondTable ? `\n${secondTable.schemaDesc}\n` : ""}
The user asks: "${nlQueryTrimmed}"

Generate one SQL SELECT query that answers this question. It runs in a small SQL engine that supports only what is listed here.
Rules:
${tables}
- Use only columns that exist in the schema, written exactly as shown, including any double quotes
- Clauses, in this order: SELECT [DISTINCT], FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, OFFSET
- Conditions: = != < > <= >=, LIKE with % and _, IN (list), BETWEEN, IS NULL, IS NOT NULL, combined with AND, OR, NOT and parentheses
- Aggregates: ${AGGREGATES.join(", ")}, including COUNT(DISTINCT column). Arithmetic: + - * /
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

export function buildInsightsPrompt(schemaDesc, sampleRows) {
  return `You are a senior data analyst. Analyze this dataset and return a full insights report.
Dataset schema:
${schemaDesc}
Sample rows (first 20):
${JSON.stringify(sampleRows, null, 1)}
You MUST return valid JSON ONLY. No markdown, no code fences, no explanation outside the JSON.
Return plain text only in all string fields — no HTML tags, no markdown, no numbered prefixes.
Required format:
{
  "summary": "2-3 sentence plain text overview of the dataset",
  "key_stats": [
    { "icon": "📊", "label": "Rows", "value": "8" },
    { "icon": "🗂️", "label": "Columns", "value": "5" }
  ],
  "data_quality": {
    "score": 85,
    "issues": ["Brief plain text issue description"]
  },
  "findings": ["Plain text finding 1", "Plain text finding 2"],
  "suggested_queries": ["What is the total revenue?", "Which region has the most rows?"],
  "issue_insights": []
}`;
}

export function buildDebuggingInsightsPrompt({ schemaDesc, sampleRows, qualityReport, rankedIssues }) {
  return `You are a senior data engineer and analyst. Debug this dataset and return a full insights report.
Dataset schema:
${schemaDesc}
Sample rows (first 20):
${JSON.stringify(sampleRows, null, 1)}
Detected data quality report:
${JSON.stringify(qualityReport, null, 2)}
Top prioritized issues (already ranked):
${JSON.stringify(rankedIssues, null, 2)}
You MUST return valid JSON ONLY. No markdown, no code fences, no explanation outside the JSON.
Return plain text only in all string fields — no HTML tags, no markdown, no numbered prefixes.
Required format:
{
  "summary": "2-3 sentence plain text overview of the dataset and its main quality problems",
  "key_stats": [
    { "icon": "📊", "label": "Rows", "value": "8" },
    { "icon": "⚠️", "label": "Issues Found", "value": "2" }
  ],
  "data_quality": {
    "score": 70,
    "issues": ["Plain text description of issue"]
  },
  "findings": ["Plain text finding about the data"],
  "suggested_queries": ["Which rows have missing revenue?", "What is the average revenue excluding nulls?"],
  "issue_insights": []
}`;
}
