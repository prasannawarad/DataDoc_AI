import { describe, expect, it } from "vitest";
import { createEntry, looksLikeSql, pickChart } from "./queryEntry.js";
import { buildNlToSqlPrompt } from "./gemini.js";
import { AGGREGATES, FUNCTIONS } from "./sqlParser.js";

describe("pickChart", () => {
  const chart = (columns, ...cells) => pickChart({ columns, rows: cells.map((c) => Object.fromEntries(columns.map((k, i) => [k, c[i]]))) });
  it("draws a line for dates, bars for categories and nothing otherwise", () => {
    expect(chart(["month", "total"], ["2024-01-01", 5], ["2024-02-01", 6])).toEqual({
      chart_type: "line", chart_config: { x_column: "month", y_column: "total", title: "total by month" },
    });
    expect(chart(["region", "note", "n"], ["West", "x", 5], [null, "y", 6])).toMatchObject({ chart_type: "bar", chart_config: { y_column: "n" } });
    expect(chart(["region"], ["West"], ["East"]).chart_type).toBe("table");
    expect(chart(["region", "n"], ["West", 5]).chart_type).toBe("table");
    expect(chart(["region", "n"]).chart_type).toBe("table");
  });
});

it("createEntry has the shape the pages read, with unique ids", () => {
  const result = { columns: ["a"], rows: [] };
  const [a, b] = [createEntry({ sql: "SELECT a FROM data", result }), createEntry({ sql: "x", result, question: "Q", chart_type: "bar", chart_config: { x_column: "a", y_column: "a" } })];
  expect(a).toMatchObject({ question: "SELECT a FROM data", explanation: "", chart_type: "table", chart_config: {}, result });
  expect(b).toMatchObject({ question: "Q", chart_type: "bar", chart_config: { x_column: "a", y_column: "a" } });
  expect(createEntry({ sql: "x", result, chart_type: "bar", chart_config: { x_column: "nope", y_column: "a" } }).chart_type).toBe("table");
  expect(a.id).not.toBe(b.id);
});

it("looksLikeSql tells SQL from English", () => {
  expect(["select * from data where x = 1", "SELECT c.id\nFROM customers c"].map((s) => looksLikeSql(s, ["data", "customers"]))).toEqual([true, true]);
  expect(["Select the best customers from the west", "What is the total?"].map((s) => looksLikeSql(s, ["data"]))).toEqual([false, false]);
});

describe("NL to SQL prompt", () => {
  it("names every function the engine has, and the second table only when there is one", () => {
    const alone = buildNlToSqlPrompt("SCHEMA-1", "How many?");
    for (const fn of [...AGGREGATES, ...Object.keys(FUNCTIONS)]) expect(alone).toContain(fn);
    expect(alone).toContain('The only table is "data"');
    const both = buildNlToSqlPrompt("SCHEMA-1", "How many?", { name: "customers", schemaDesc: "SCHEMA-2" });
    expect(both).toContain("SCHEMA-2");
    expect(both).toContain("INNER JOIN customers ON");
  });
});

it("createEntry survives any shape of AI answer", () => {
  const result = { columns: ["a", "b"], rows: [{ a: 1, b: 2 }] };
  for (const bad of [{ x: 1 }, ["bar"], 5, null, true]) {
    const e = createEntry({ sql: "S", result, question: bad, explanation: bad, chart_type: bad, chart_config: bad });
    expect([typeof e.question, typeof e.explanation, e.chart_type]).toEqual(["string", "string", "table"]);
  }
  const e = createEntry({ sql: "S", result, chart_type: "bar", chart_config: { x_column: "a", y_column: "b", title: { t: 1 }, onclick: "x" } });
  expect(e).toMatchObject({ chart_type: "bar", chart_config: { x_column: "a", y_column: "b", title: "" } });
  expect(createEntry({ sql: "S", result, chart_type: "constructor", chart_config: { x_column: "a", y_column: "b" } }).chart_type).toBe("table");
});
