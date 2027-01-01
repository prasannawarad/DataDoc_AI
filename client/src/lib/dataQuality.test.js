import { describe, expect, it } from "vitest";
import { executeQuery } from "./sqlEngine.js";
import { isMissing, toNumber } from "./values.js";
import {
  detectDuplicates, detectHighCardinality, detectInconsistentCategories, detectMissing, detectOutliers, detectTypeIssues, runQualityChecks,
} from "./dataQuality.js";

// Awkward names on purpose: a space, a keyword, a quote, and names the generated SQL might use as aliases.
const columns = ["row label", "order", 'unit "net" price', "count", "Sales Region"];
const types = { "row label": "string", order: "number", 'unit "net" price': "number", count: "number", "Sales Region": "string" };
const rows = Array.from({ length: 40 }, (_, i) => ({
  "row label": `R-${i}`,
  order: i % 9 === 0 ? "" : String(i),
  'unit "net" price': i === 7 ? "0.9" : String(0.001 + (i % 5) / 10000),
  count: i % 10 === 3 ? (i === 3 ? "N/A" : "two") : i === 4 ? "null" : "5",
  "Sales Region": ["West", "west ", "East", "O'Hare"][i % 4],
}));
rows.push({ ...rows[0] }, { ...rows[0], order: "null" }, { ...rows[5] });

const run = (sql) => executeQuery(rows, columns, sql).rows;
const price = 'unit "net" price';

describe("fixQuery and viewQuery do what the label says", () => {
  it("missing", () => {
    const issues = detectMissing(rows, columns);
    expect(issues.map((i) => i.column)).toEqual(["order", "count"]);
    for (const i of issues) {
      expect(run(i.viewQuery)).toHaveLength(i.missingCount);
      const fixed = run(i.fixQuery);
      expect(fixed).toHaveLength(rows.length - i.missingCount);
      expect(fixed.some((r) => isMissing(r[i.column]))).toBe(false);
    }
  });
  it("duplicates", () => {
    const issue = detectDuplicates(rows, columns);
    expect(issue.duplicateCount).toBe(3);
    const fixed = run(issue.fixQuery);
    expect(fixed).toHaveLength(40);
    expect(detectDuplicates(fixed, columns)).toBeNull();
    expect(run(issue.viewQuery).map((r) => r.occurrences)).toEqual([3, 2]);
  });
  it("type mismatch", () => {
    const [issue, ...rest] = detectTypeIssues(rows, types);
    expect(rest).toEqual([]);
    expect(issue).toMatchObject({ column: "count", badValueCount: 4 });
    const fixed = run(issue.fixQuery);
    expect(fixed).toHaveLength(rows.length - 4);
    expect(fixed.every((r) => isMissing(r.count) || toNumber(r.count) !== null)).toBe(true);
    expect(run(issue.viewQuery)).toEqual([{ count: "two", row_count: 3 }, { count: "N/A", row_count: 1 }]);
  });
  it("outliers", () => {
    const [issue] = detectOutliers(rows, [price]);
    expect(issue.outlierCount).toBe(1);
    expect(run(issue.viewQuery).map((r) => r[price])).toEqual(["0.9"]);
    expect(run(issue.fixQuery)).toHaveLength(rows.length - 1);
  });
  it("outlier fix keeps rows it knows nothing about", () => {
    const data = [...Array(30).fill("5"), "900", "", "N/A"].map((v) => ({ v }));
    const [issue] = detectOutliers(data, ["v"]);
    expect(executeQuery(data, ["v"], issue.fixQuery).rows).toHaveLength(32);
  });
  it("high cardinality", () => {
    const [issue] = detectHighCardinality(rows, ["row label"]);
    expect(run(issue.viewQuery)).toEqual([{ total_rows: 43, unique_values: issue.uniqueCount }]);
    expect(run(issue.fixQuery)[0]).toEqual({ "row label": "R-0", row_count: 3 });
  });
  it("inconsistent categories", () => {
    const [issue] = detectInconsistentCategories(rows, ["Sales Region"]);
    expect(issue.groups).toBe(1);
    expect(run(issue.viewQuery).map((r) => r["Sales Region"]).sort()).toEqual(["East", "O'Hare", "West", "west "]);
    const fixed = run(issue.fixQuery);
    expect(fixed.map((r) => r["Sales Region_clean"]).sort()).toEqual(["east", "o'hare", "west"]);
    expect(fixed.reduce((n, r) => n + r.row_count, 0)).toBe(rows.length);
  });
});

describe("runQualityChecks", () => {
  const report = runQualityChecks(rows, columns, types);
  it("finds every issue type, and both queries of each run", () => {
    expect(new Set(report.issues.map((i) => i.issue))).toEqual(
      new Set(["missing", "duplicates", "type_mismatch", "outlier", "high_cardinality", "inconsistent_categories"])
    );
    for (const issue of report.issues) {
      expect(run(issue.sql).length, issue.sql).toBeGreaterThan(0);
      expect(run(issue.viewSql).length, issue.viewSql).toBeGreaterThan(0);
    }
  });
  it("a column of names costs nothing and is no problem", () => {
    const [info] = report.issues.filter((i) => i.issue === "high_cardinality");
    expect(info.severity).toBe("info");
    expect(report.issues.at(-1)).toBe(info);
    expect(report.summary).toMatchObject({ total: report.issues.length - 1, info: 1 });
    const { high, medium, low } = report.summary;
    expect(report.score).toBe(Math.max(0, 100 - high * 15 - medium * 7 - low * 3));
  });
  it("handles an empty table", () => expect(runQualityChecks([], [], {}).score).toBe(100));
});
