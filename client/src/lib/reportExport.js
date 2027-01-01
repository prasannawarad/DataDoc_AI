/** Builds the session's Markdown report and downloads it. */

const oneLine = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
/** Names and questions come from the user's file, so Markdown and HTML in them must show as typed. */
const plain = (v) => oneLine(v).replace(/[\\`*_[\]<>|]/g, "\\$&");

/** A fence must be longer than any run of backticks inside it. */
function codeBlock(text) {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}sql\n${text}\n${fence}`;
}

const section = (title, lines, empty) => [`## ${title}`, "", ...(lines.length ? lines : [empty]), ""];

export function generateMarkdownReport({ fileName, rowCount, columns, columnTypes, qualityReport, queryHistory, insights }) {
  const { issues, score, summary } = qualityReport;
  const rows = (n) => `${n.toLocaleString("en-US")} row${n === 1 ? "" : "s"}`;
  return [
    `# Data report: ${plain(fileName)}`,
    "",
    `${rows(rowCount)}, ${columns.length} columns. Quality score ${score} of 100: ${summary.high} high, ${summary.medium} medium and ${summary.low} low issues.`,
    "",
    ...section("Columns", columns.map((c) => `- ${plain(c)}: ${columnTypes[c]}`), "None."),
    ...section("Data quality", issues.map((i) => `- **${i.severity === "info" ? "good to know" : i.severity}**: ${plain(i.description)}`), "No problems found."),
    ...section(
      "Queries",
      queryHistory.flatMap((q) => [`### ${plain(q.question)}`, "", rows(q.result.rows.length), "", codeBlock(q.sql), ""]),
      "None run."
    ),
    ...(insights ? describeInsights(insights) : section("AI summary", [], "Not requested.")),
  ].join("\n");
}

function describeInsights({ summary, key_stats, findings, advice }) {
  return section("AI summary", [
    "Written by AI from a small sample. Check it before relying on it.",
    "",
    ...(summary ? [plain(summary), ""] : []),
    ...key_stats.map((s) => `- ${plain(s.label)}: ${plain(s.value)}`),
    ...findings.map((f) => `- ${plain(f)}`),
    ...advice.flatMap((a) => ["", `### ${plain(a.issue.description)}`, "", plain(a.explanation), "", ...a.steps.map((s) => `- ${plain(s)}`)]),
  ]);
}

export function exportReport(session) {
  const url = URL.createObjectURL(new Blob([generateMarkdownReport(session)], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "report.md";
  link.click();
  URL.revokeObjectURL(url);
}
