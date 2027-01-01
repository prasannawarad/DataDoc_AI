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
const file = (name, text) => ({ name, arrayBuffer: async () => new TextEncoder().encode(text).buffer });
const upload = (f) => act(async () => ctx.handleFileUpload({ target: { files: [f] } }));
const aiReplies = (reply) => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ text: JSON.stringify(await reply) })));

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
  expect(ctx.error).toMatch(/Couldn't read bad.csv/);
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

const html = (status) => new Response("<!DOCTYPE html>", { status });
it.each([
  ["the proxy can't be reached", () => Promise.reject(new TypeError("Failed to fetch")), /can't be reached/],
  ["the site answers with its HTML page", async () => html(200), /isn't set up on this site/],
  ["the route is missing", async () => html(404), /isn't set up on this site/],
  ["the key is missing", async () => Response.json({ error: "Server is not configured with GEMINI_API_KEY." }, { status: 503 }), /isn't set up on this site/],
  ["the quota is used up", async () => html(429), /limit/],
  ["the request is too big", async () => html(413), /too much to send/],
  ["the answer is empty", async () => new Response(""), /empty answer/],
  ["the answer is cut off", async () => new Response('{"text":"{'), /couldn't be read/],
  ["the answer isn't text", async () => Response.json({ text: {} }), /couldn't be read/],
  ["the AI answers with prose", async () => Response.json({ text: "Sorry, no." }), /couldn't be read/],
])("explains it when %s, and SQL still works", async (_, reply, message) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(reply));
  await upload(file("a.csv", "id,v\n1,2\n"));
  await act(async () => ctx.setNlQuery("How many rows?"));
  await act(async () => ctx.submitQuery());
  expect(ctx).toMatchObject({ queryLoading: false, error: "", nlQuery: "How many rows?" });
  expect(ctx.aiError).toMatch(message);

  await act(async () => ctx.generateInsights());
  expect(ctx).toMatchObject({ insightsLoading: false, insights: null });
  expect(ctx.aiError).toMatch(message);

  await act(async () => ctx.runSql("SELECT v FROM data"));
  expect(ctx.aiError).toBe("");
  expect(ctx.queryHistory).toHaveLength(1);
});

it("stops an insights request when a new file loads, and never shows the old file's answer", async () => {
    let answer;
    let signal;
    vi.stubGlobal("fetch", vi.fn((_, options) => {
      signal = options.signal;
      return new Promise((resolve) => (answer = (summary) => resolve(Response.json({ text: JSON.stringify({ summary }) }))));
    }));
    await upload(file("old.csv", "id,v\n1,2\n"));
    await act(async () => void ctx.generateInsights());
    const answerOld = answer;
    const oldSignal = signal;
    expect(ctx.insightsLoading).toBe(true);

    await upload(file("new.csv", "id,w\n1,2\n"));
    expect(oldSignal.aborted).toBe(true);
    expect(ctx).toMatchObject({ insightsLoading: false, insights: null });

    // The new file's request starts while the old one is still open; the old answer comes last.
    await act(async () => void ctx.generateInsights());
    await act(async () => answer("about new"));
    await act(async () => answerOld("about old"));
    expect(ctx).toMatchObject({ insightsLoading: false, aiError: "", insights: { summary: "about new" } });
});

it("asks for insights once, even if two pages ask", async () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  await upload(file("a.csv", "id,v\n1,2\n"));
  await act(async () => { ctx.generateInsights(); ctx.generateInsights(); });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("puts the sample customers back without losing the history", async () => {
  await act(async () => ctx.loadSample());
  await act(async () => ctx.runSql("SELECT * FROM data"));
  await act(async () => ctx.clearSecondTable());
  await act(async () => ctx.restoreSampleCustomers());
  expect(ctx.secondTable.name).toBe("customers");
  expect(ctx.queryHistory).toHaveLength(1);
});

it("one insights request brings advice for the top three issues", async () => {
  await act(async () => ctx.loadSample());
  aiReplies({ summary: "S", issue_advice: [1, 2, 3].map((issue) => ({ issue, explanation: `why ${issue}`, steps: ["do"] })) });
  await act(async () => ctx.generateInsights());
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(ctx.insights.advice.map((a) => a.explanation)).toEqual(["why 1", "why 2", "why 3"]);
  const sent = JSON.parse(fetch.mock.calls[0][1].body);
  expect(sent.sampleRows).toHaveLength(5);
  expect(sent.quality.issues[0].description).toBe(ctx.insights.advice[0].issue.description);
});

it("only the newest file counts, even if an older one finishes later", async () => {
  let finish;
  const slow = { name: "slow.csv", arrayBuffer: () => new Promise((r) => (finish = () => r(new TextEncoder().encode("a\n1").buffer))) };
  await upload(slow);
  expect(ctx.readingFile.name).toBe("slow.csv");
  await act(async () => ctx.loadSample());
  expect(ctx.readingFile).toBeNull();
  await act(async () => finish());
  expect(ctx.fileName).toBe("sample_retail_orders.csv");
});

it("keeps what was typed while the AI worked, and can stop waiting", async () => {
  await upload(file("a.csv", "id,v\n1,2\n"));
  let answer;
  const ask = async (text) => {
    aiReplies(new Promise((resolve) => (answer = resolve)));
    await act(async () => ctx.setNlQuery(text));
    await act(async () => void ctx.submitQuery());
  };
  await ask("How many rows?");
  expect(ctx.askedQuestion).toBe("How many rows?");
  await act(async () => ctx.setNlQuery("And next?"));
  await act(async () => answer({ sql: "SELECT COUNT(*) AS n FROM data" }));
  expect(ctx).toMatchObject({ nlQuery: "And next?", queryLoading: false, activeQuery: { byAi: true } });

  await ask("Again?");
  const { signal } = fetch.mock.calls[0][1];
  await act(async () => ctx.stopWaiting());
  expect(signal.aborted).toBe(true); // So it doesn't use the quota for nothing.
  await act(async () => answer({ sql: "SELECT v FROM data" }));
  expect(ctx).toMatchObject({ nlQuery: "Again?", queryLoading: false, queryHistory: [{ question: "How many rows?" }] });
});

it("shows exactly what it sends", async () => {
  await upload(file("a.csv", "id,v\n1,2\n"));
  aiReplies({ sql: "SELECT v FROM data", summary: "s" });
  await act(async () => ctx.submitQuery("How many?"));
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(ctx.questionPayload("How many?"));
  const { payload } = ctx.summaryRequest();
  await act(async () => ctx.generateInsights());
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(payload);
});

it("an AI answer with nothing in it is an error, not an empty summary", async () => {
  await upload(file("a.csv", "id,v\n1,2\n"));
  aiReplies({ findings: [5] });
  await act(async () => ctx.generateInsights());
  expect(ctx).toMatchObject({ insights: null, aiErrorPage: "summary" });
  expect(ctx.aiError).toMatch(/empty answer/);
});

it("knows which error came from SQL, and which SQL it was", async () => {
  await upload(file("a.csv", "id,v\n1,2\n"));
  await act(async () => ctx.runSql("SELECT nope FROM data"));
  expect(ctx.failedSql.sql).toBe("SELECT nope FROM data");
  await act(async () => ctx.setError("Something else"));
  expect(ctx.failedSql).toBeNull();
});
