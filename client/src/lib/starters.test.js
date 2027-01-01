import { expect, it } from "vitest";
import { buildDataset } from "./dataset.js";
import { getSampleOrdersCsv } from "./sampleData.js";
import { executeQuery } from "./sqlEngine.js";
import { getStarters } from "./starters.js";

it("every starter question runs on any file", () => {
  const files = [getSampleOrdersCsv(), "only\nabc\ndef", "a b,select\n1,x\n2,x\n3,y\n4,y", "when,who\n2024-01-05,a\n2024-02-05,b\n2024-02-06,c", "x\n\n\n1"];
  for (const text of files) {
    const { rows, columns, columnProfile } = buildDataset(text, "t.csv");
    const starters = getStarters(columnProfile);
    expect(starters.length).toBeGreaterThan(1);
    expect(starters.length).toBeLessThan(6);
    for (const { sql } of starters) expect(executeQuery(rows, columns, sql).rows.length).toBeGreaterThan(0);
  }
});

it("asks about the money column and the first category", () => {
  const { columnProfile } = buildDataset(getSampleOrdersCsv(), "t.csv");
  expect(getStarters(columnProfile).map((s) => s.question)).toEqual([
    "How many rows does each region have?",
    "What is the average Unit Price?",
    "Which region has the highest average Unit Price?",
    "How does Unit Price change month by month?",
    "What are the 10 highest values of Unit Price?",
  ]);
});
