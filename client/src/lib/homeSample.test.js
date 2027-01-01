/**
 * The first page shows real output for the sample file, but must not run the engine before it can paint. So this
 * test works everything out and keeps it in homeSample.json. If the sample, a check or a wording changes, it fails:
 *   npx vitest run src/lib/homeSample.test.js -u     writes the file again. Then look at the page.
 */
import { expect, it } from "vitest";
import { buildDataset } from "./dataset.js";
import { plainIssue, rowsLeft } from "./issueText.js";
import { issueFacts, marksFor, viewIssue } from "./issueView.js";
import { getSampleOrdersCsv, SAMPLE_FILE_NAME, TOUR_QUESTIONS } from "./sampleData.js";
import { executeQuery } from "./sqlEngine.js";
import { isMissing, showValue } from "./values.js";

const LINES = [7, 11, 12, 15, 57, 80, 81, 82, 150, 151]; // Rows of the file with one of each mark, and neighbours to compare.
const AS_WRITTEN = "SELECT region, COUNT(*) AS orders, ROUND(AVG(revenue), 2) AS avg_order FROM data GROUP BY region ORDER BY avg_order DESC";

const table = buildDataset(getSampleOrdersCsv(), SAMPLE_FILE_NAME);
const { rows, columns, rowLines, columnProfile, qualityReport } = table;
const { issues, score } = qualityReport;
const run = (sql) => executeQuery(rows, columns, sql).rows;
const allMarks = marksFor(issues, table);

/** The pen's short note in the margin. */
function noteFor(row, mark) {
  const issue = issues.find((i) => i.id === mark.issueId);
  if (issue.issue === "duplicates") return mark.says;
  if (issue.issue === "missing") return `no ${issue.column}`;
  if (issue.issue === "type_mismatch") return "a word, not a number";
  if (issue.issue === "inconsistent_categories") {
    const clean = (v) => v.trim().toLowerCase();
    const usual = rows.map((r) => r.region).find((v) => clean(v) === clean(row.region) && !issue.rule.unusual.includes(v));
    return `same place as ${usual}?`;
  }
  const others = new Set(rows.filter((r) => r.product === row.product && r["Unit Price"] !== row["Unit Price"]).map((r) => r["Unit Price"]));
  expect(others.size).toBe(1); // Or the note below would be untrue.
  const name = row.product.toLowerCase();
  return `other ${name}${name.endsWith("s") ? "" : "s"} are ${[...others][0]}`;
}

function problemFor(issue) {
  const words = plainIssue(issue, issueFacts(issue, table, columnProfile));
  const isSpelling = issue.issue === "inconsistent_categories";
  const tally = (cleaned) => {
    const view = viewIssue(issue, table, { cleaned });
    const odd = new Set(view.marks.map((m) => m.row));
    return view.rows.map((r, i) => ({ name: showValue(view.names?.[i] ?? r[view.columns[0]] ?? ""), count: r[view.columns[1]], ...(odd.has(i) && { odd: true }) })).filter((r) => r.name);
  };
  return {
    kind: issue.issue,
    title: words.title,
    reason: words.reason,
    fixNote: words.fixNote,
    sql: issue.sql,
    found: issue.affectedRows,
    left: rowsLeft(issue, rows.length),
    ...(isSpelling && { before: tally(false), after: tally(true) }),
  };
}

const shown = LINES.map((line) => {
  const index = rowLines.indexOf(line);
  const row = rows[index];
  const marks = allMarks.filter((m) => m.row === index);
  return {
    line,
    cells: columns.map((c) => row[c]),
    ...(marks.length && {
      problem: marks[0].issueId,
      note: noteFor(row, marks[0]),
      marks: Object.fromEntries(marks.map((m) => [m.column ?? "*", m.type])),
    }),
  };
});

const cleanRegions = TOUR_QUESTIONS.find((q) => q.id === "clean-regions");

it("homeSample.json is what the engine says about the sample file", async () => {
  const sample = {
    fileName: SAMPLE_FILE_NAME,
    rowCount: rows.length,
    score,
    problemCount: qualityReport.summary.total,
    columns,
    rows: shown,
    problems: Object.fromEntries(issues.filter((i) => shown.some((r) => r.problem === i.id)).map((i) => [i.id, problemFor(i)])),
    regions: {
      asWritten: { sql: AS_WRITTEN, rows: run(AS_WRITTEN).map((r) => ({ name: r.region, average: r.avg_order, orders: r.orders })) },
      cleaned: { sql: cleanRegions.sql, rows: run(cleanRegions.sql).map((r) => ({ name: r.clean_region, average: r.avg_order, orders: r.orders })) },
    },
  };
  await expect(`${JSON.stringify(sample, null, 1)}\n`).toMatchFileSnapshot("./homeSample.json");
});

it("what the first page says about the regions is true", () => {
  const before = run(AS_WRITTEN);
  const after = run(cleanRegions.sql);
  expect(before[0].region).toBe("North");
  expect(after.map((r) => r.clean_region)).toEqual(["EAST", "NORTH", "WEST", "SOUTH"]);

  // "One of its 47 orders is headphones at 14900 instead of 149": without that one, North no longer leads.
  const north = rows.filter((r) => r.region === "North");
  const odd = north.filter((r) => Number(r["Unit Price"]) > 1000);
  expect(north).toHaveLength(47);
  expect(odd.map((r) => [r.product, r["Unit Price"]])).toEqual([["Headphones", "14900"]]);
  const fixed = rows.map((r) => (r === odd[0] ? { ...r, "Unit Price": "149", revenue: "149" } : r));
  expect(executeQuery(fixed, columns, AS_WRITTEN).rows[0].region).not.toBe("North");

  // "West and East are each split in two", and the cleaned query leaves out blank regions and two orders.
  const spellings = new Set(rows.map((r) => r.region).filter((v) => !isMissing(v)));
  expect([...spellings].sort()).toEqual(["East", "East ", "North", "South", "West", "west"]);
  expect(rows.filter((r) => Number(r.revenue) >= 1000)).toHaveLength(2);
});
