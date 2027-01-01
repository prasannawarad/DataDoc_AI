// The AI sometimes adds simple formatting. Anything else between < and > is its text, such as "a < b".
const FORMATTING = /<\/?(b|strong|i|em|u|code|p|br|ul|ol|li)\s*\/?>/gi;
const list = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (typeof v === "string" ? v.replace(FORMATTING, "").trim() : "");
const texts = (v) => list(v).map(text).filter(Boolean);

/**
 * Keeps only the parts of the AI's report that have the shape the page can show.
 * The AI numbers its advice 1, 2, 3, in the order of topIssues.
 */
export function cleanInsights(answer, topIssues = []) {
  const advice = list(answer?.issue_advice).map((a) => ({
    issue: topIssues[Number(a?.issue) - 1],
    explanation: text(a?.explanation),
    steps: texts(a?.steps).map((s) => s.replace(/^(\d+[.)]|-)\s*/, "")),
  }));
  return {
    summary: text(answer?.summary),
    key_stats: list(answer?.key_stats)
      .filter((s) => s && typeof s.label === "string")
      .map((s) => ({ icon: String(s.icon ?? ""), label: s.label, value: String(s.value ?? "") })),
    findings: texts(answer?.findings),
    suggested_queries: texts(answer?.suggested_queries),
    advice: advice.filter((a, i) => a.issue && (a.explanation || a.steps.length) && advice.findIndex((b) => b.issue === a.issue) === i),
  };
}

/** True when nothing in the AI's answer could be used. */
export const isEmptyReport = ({ summary, key_stats, findings, suggested_queries, advice }) =>
  !summary && ![key_stats, findings, suggested_queries, advice].some((part) => part.length);
