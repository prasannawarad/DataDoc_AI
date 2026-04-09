/**
 * issueInsights.js
 * Pure prompt builder for per-issue debugging insight.
 *
 * NOTE: Network calls must go through the single Gemini entrypoint (useGemini),
 * so this module intentionally contains NO fetch logic.
 */

export function buildIssueInsightPrompt(issue, schema) {
  return `You are a senior data engineer doing data debugging.

Dataset schema (for context):
${JSON.stringify(schema, null, 2)}

Detected data quality issue:
${JSON.stringify(issue, null, 2)}

Explain this issue in practical terms for someone trying to analyze the dataset. Return ONLY valid JSON. No markdown. No explanation.

For the string values "explanation", "impact", and "recommendation": return plain text only. Do not use HTML tags, markdown, or any markup.

Return recommendation as a newline-separated list of plain text steps. No HTML, no markdown, no numbered prefixes.
{
  "explanation": "Why this issue matters and what it means",
  "impact": "How it can distort analysis or dashboards (be specific)",
  "recommendation": "What to do next, including any safe SQL cleanup/validation guidance"
}`;
}

