// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataDocProvider, useDataDoc } from "./DataDocContext.jsx";
import { TOUR_QUESTIONS } from "../lib/sampleData.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let ctx;
let root;
const Probe = () => ((ctx = useDataDoc()), null);
const file = (name, text) => ({ name, text: async () => text });
const upload = (f) => act(async () => ctx.handleFileUpload({ target: { files: [f] } }));
const aiReplies = (reply) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ text: JSON.stringify(await reply) }) })));

beforeEach(async () => {
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("No AI in this test"); }));
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<MemoryRouter><DataDocProvider><Probe /></DataDocProvider></MemoryRouter>));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

it("runs the whole tour from the sample without calling the AI", async () => {
  await act(async () => ctx.loadSample());
  expect(ctx).toMatchObject({ isSample: true, fileName: "sample_retail_orders.csv", secondTable: { name: "customers" } });
  expect(ctx.joinSuggestions[0].leftColumn).toBe("customer_id");
  expect(ctx.columnProfile).toHaveLength(10);
  for (const { sql, ...details } of TOUR_QUESTIONS) await act(async () => ctx.runSql(sql, details));
  expect(ctx.error).toBe("");
  expect(ctx.queryHistory).toHaveLength(5);
  expect(ctx.activeQuery.question).toBe(TOUR_QUESTIONS[4].question);
  expect(ctx.refinements.length).toBeGreaterThan(0);
  await act(async () => ctx.runSql(ctx.refinements[0].sql, { question: ctx.refinements[0].label }));
  expect(ctx.queryHistory).toHaveLength(6);
  expect(fetch).not.toHaveBeenCalled();
});

it("a new file clears the history, second table and sample flag", async () => {
  await act(async () => ctx.loadSample());
  await act(async () => ctx.runSql("SELECT * FROM data"));
  await upload(file("mine.csv", "id,v\n1,2\n"));
  expect(ctx).toMatchObject({ isSample: false, fileName: "mine.csv", secondTable: null, joinSuggestions: [], queryHistory: [], activeQuery: null });
});

it("adds and clears a second table", async () => {
  await upload(file("a.csv", "id,v\n1,2\n2,3\n"));
  await act(async () => ctx.addSecondTable(file("My Teams.csv", "id,team\n1,x\n")));
  expect(ctx.secondTable).toMatchObject({ name: "my_teams", columns: ["id", "team"] });
  await act(async () => ctx.runSql(ctx.joinSuggestions[0].sql));
  expect(ctx.activeQuery.result.rows).toHaveLength(1);
  await act(async () => ctx.addSecondTable(file("bad.csv", "only")));
  expect(ctx.error).toMatch(/Failed to parse CSV/);
  expect(ctx.secondTable.name).toBe("my_teams");
  await act(async () => ctx.clearSecondTable());
  expect(ctx.secondTable).toBeNull();
});

it("shows SQL mistakes and leaves the history alone", async () => {
  await upload(file("a.csv", "id,v\n1,2\n"));
  let entry;
  await act(async () => (entry = ctx.runSql("SELECT nope FROM data")));
  expect(entry).toBeNull();
  expect(ctx.error).toMatch(/Unknown column "nope"/);
  expect(ctx.queryHistory).toEqual([]);
});

it("SQL in the question box skips the AI; a question uses it", async () => {
  await upload(file("a.csv", "id,v\n1,2\n"));
  await act(async () => ctx.setNlQuery("SELECT v FROM data"));
  await act(async () => ctx.submitQuery());
  expect(fetch).not.toHaveBeenCalled();
  expect(ctx.queryHistory).toHaveLength(1);

  aiReplies({ sql: "SELECT COUNT(*) AS n FROM data", chart_type: "table" });
  await act(async () => ctx.setNlQuery("How many rows?"));
  await act(async () => ctx.submitQuery());
  expect(ctx.activeQuery).toMatchObject({ question: "How many rows?", result: { rows: [{ n: 1 }] } });
});

it("drops an AI answer that arrives after a new file", async () => {
  await upload(file("a.csv", "id,v\n1,2\n"));
  let answer;
  aiReplies(new Promise((resolve) => (answer = resolve)));
  await act(async () => ctx.setNlQuery("How many rows?"));
  await act(async () => void ctx.submitQuery());
  expect(ctx.queryLoading).toBe(true);
  await upload(file("b.csv", "id,w\n1,2\n"));
  await act(async () => answer({ sql: "SELECT v FROM data", chart_type: "table" }));
  expect(ctx).toMatchObject({ queryLoading: false, error: "", queryHistory: [] });
});
