import { describe, expect, it } from "vitest";
import { buildPrompt } from "../../../server/src/prompts.js";
import { insightsPayload, queryPayload, sendableIssues } from "./aiPayload.js";
import { buildDataset } from "./dataset.js";
import { AGGREGATES, FUNCTIONS } from "./sqlParser.js";

const rows = Array.from({ length: 30 }, (_, i) => `row${i},${"x".repeat(200)}${i}`).join("\n");
const data = buildDataset(`Order Ref,note\n${rows}`, "a.csv");
const other = buildDataset("id,city\n1,Dallas", "b.csv", "customers");

describe("what is sent to the AI", () => {
  it("a question sends three short samples per column, for both tables", () => {
    const payload = queryPayload("How many?", [data, other]);
    expect(payload.tables[0].columns[0]).toEqual({ name: '"Order Ref"', type: "string", uniqueCount: 30, samples: ["row0", "row1", "row2"] });
    expect(payload.tables[0].columns[1].samples[0]).toHaveLength(40);
    expect(JSON.stringify(payload)).not.toContain("row3");
    expect(payload.tables[1].name).toBe("customers");
  });
  it("a summary sends five rows with short cells, and only the first table", () => {
    const payload = insightsPayload(data, { score: 50, rankedIssues: Array(30).fill({ severity: "low", description: "d", sql: "SECRET SQL" }) });
    expect(payload.sampleRows).toHaveLength(5);
    expect(payload.sampleRows[0][1]).toHaveLength(80);
    expect(payload.quality.issues).toHaveLength(20);
    expect(JSON.stringify(payload)).not.toMatch(/row5|SECRET/);
  });
  it("a summary quotes no more than 80 characters of a cell, and no problem from a column it leaves out", () => {
    const names = Array.from({ length: 70 }, (_, i) => `c${i}`);
    const line = (i) => names.map((_, c) => (c === 3 && i === 20 ? "z".repeat(500) : c === 65 && i === 5 ? "" : i)).join(",");
    const wide = buildDataset([names.join(","), ...Array.from({ length: 30 }, (_, i) => line(i))].join("\n"), "w.csv");
    const rankedIssues = sendableIssues(wide.qualityReport.issues, wide.columns);
    const sent = JSON.stringify(insightsPayload(wide, { score: 50, rankedIssues }));
    expect(sent).toMatch(/Type mismatch in .{0,4}"c3/);
    expect(sent).toContain("z".repeat(80));
    expect(sent).not.toContain("z".repeat(81));
    expect(wide.qualityReport.issues.some((i) => i.column === "c65")).toBe(true);
    expect(sent).not.toContain("c65");
  });
  it("fits the server's prompt, which names every function the SQL engine has", () => {
    const alone = buildPrompt("query", queryPayload("How many?", [data]));
    for (const fn of [...AGGREGATES, ...Object.keys(FUNCTIONS)]) expect(alone).toContain(fn);
    expect(alone).toContain('The only table is "data"');
    expect(buildPrompt("query", queryPayload("How many?", [data, other]))).toContain("INNER JOIN customers ON");
    expect(buildPrompt("insights", insightsPayload(data, { score: 50, rankedIssues: [] }))).toContain('"issue_advice": []');
  });
});
