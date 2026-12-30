import { describe, expect, it } from "vitest";
import { buildPrompt } from "../../../server/src/prompts.js";
import { insightsPayload, queryPayload } from "./aiPayload.js";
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
  it("fits the server's prompt, which names every function the SQL engine has", () => {
    const alone = buildPrompt("query", queryPayload("How many?", [data]));
    for (const fn of [...AGGREGATES, ...Object.keys(FUNCTIONS)]) expect(alone).toContain(fn);
    expect(alone).toContain('The only table is "data"');
    expect(buildPrompt("query", queryPayload("How many?", [data, other]))).toContain("INNER JOIN customers ON");
    expect(buildPrompt("insights", insightsPayload(data, { score: 50, rankedIssues: [] }))).toContain('"issue_advice": []');
  });
});
