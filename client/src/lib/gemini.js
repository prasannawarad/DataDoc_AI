/**
 * Gemini API + prompt templates — extracted from DataDocAI monolith.
 */

// Prompt templates only. All Gemini network calls must go through the server proxy.

export function buildNlToSqlPrompt(schemaDesc, nlQueryTrimmed) {
  return `You are a SQL expert. Given this dataset schema:
${schemaDesc}

The user asks: "${nlQueryTrimmed}"

Generate a SQL SELECT query for table "data" that answers this question.
Rules:
- Use only columns that exist in the schema
- Column names are case-sensitive, use them exactly as shown
- Use standard SQL syntax (SELECT, FROM data, WHERE, GROUP BY, ORDER BY, LIMIT)
- For text comparisons, use LIKE with % wildcards
- Keep it simple and correct

Also determine the best visualization type for the results.

Return ONLY valid JSON. No markdown. No explanation.
{
  "sql": "SELECT ...",
  "explanation": "Brief explanation of what this query does",
  "chart_type": "bar" | "line" | "pie" | "scatter" | "table",
  "chart_config": {
    "x_column": "column name for x-axis",
    "y_column": "column name for y-axis or values",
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
