const list = (v) => (Array.isArray(v) ? v : []);
const texts = (v) => list(v).filter((item) => typeof item === "string" && item.trim());

/** Keeps only the parts of the AI's report that have the shape the page can show. */
export function cleanInsights(answer) {
  return {
    summary: typeof answer?.summary === "string" ? answer.summary : "",
    key_stats: list(answer?.key_stats)
      .filter((s) => s && typeof s.label === "string")
      .map((s) => ({ icon: String(s.icon ?? ""), label: s.label, value: String(s.value ?? "") })),
    findings: texts(answer?.findings),
    suggested_queries: texts(answer?.suggested_queries),
  };
}
