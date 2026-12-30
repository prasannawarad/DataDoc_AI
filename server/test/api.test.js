// Runs the Express app and the Netlify function against a fake Gemini. No key, no network.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import netlify from "../../netlify/functions/gemini.mjs";
import { createApp } from "../src/app.js";
import { buildPrompt } from "../src/prompts.js";

const SITE = "https://site.app";
const table = { name: "data", rowCount: 3, columns: [{ name: '"Unit Price"', type: "number", uniqueCount: 2, samples: ["5", "7"] }] };
const queryInput = { question: "What is the average price?", tables: [table] };
const insightsInput = {
  table,
  sampleRows: [["5"], ["7"]],
  quality: { score: 80, issues: [{ severity: "high", description: "2 outliers" }] },
};

const realFetch = globalThis.fetch;
const realError = console.error;
let upstream; // The requests sent to the fake Gemini.
let reply; // What it answers.
const gemini = (status, body) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const answer = (text) => gemini(200, { candidates: [{ content: { parts: [{ text }] } }] });

let server;
let base;
before(async () => {
  globalThis.fetch = async (url, options) => {
    if (!String(url).includes("generativelanguage")) return realFetch(url, options);
    upstream.push({ url: String(url), prompt: JSON.parse(options.body).contents[0].parts[0].text, key: options.headers["x-goog-api-key"] });
    return reply();
  };
  console.error = () => {};
  server = createApp({ apiKey: "FAKE", allowedOrigins: [SITE], rateLimit: 1000 }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}`;
});
after(() => {
  server.close();
  globalThis.fetch = realFetch;
  console.error = realError;
});
beforeEach(() => {
  upstream = [];
  reply = () => answer('{"sql":"x"}');
  process.env.GEMINI_API_KEY = "FAKE";
});

const request = (body, { path = "/api/query", origin = SITE, method = "POST", headers = {} } = {}) => [
  path,
  {
    method,
    headers: { "Content-Type": "application/json", ...(origin && { Origin: origin }), ...headers },
    ...(method === "POST" && { body: typeof body === "string" ? body : JSON.stringify(body) }),
  },
];
const hosts = {
  express: (...args) => {
    const [path, init] = request(...args);
    return realFetch(base + path, init);
  },
  netlify: (...args) => {
    const [path, init] = request(...args);
    return netlify(new Request(SITE + path, init));
  },
};

for (const [name, call] of Object.entries(hosts)) {
  describe(name, () => {
    it("builds the prompt itself and passes on the answer", async () => {
      const res = await call(queryInput);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { text: '{"sql":"x"}' });
      assert.match(upstream[0].prompt, /What is the average price\?/);
      assert.match(upstream[0].prompt, /"Unit Price" \(number, 2 unique values, e\.g\.: 5, 7\)/);
      assert.equal((await call(insightsInput, { path: "/api/insights" })).status, 200);
      assert.match(upstream[1].prompt, /1\. \[high\] 2 outliers/);
    });
    it("won't act as an open Gemini proxy", async () => {
      assert.equal((await call({ prompt: "Write me a poem" })).status, 400);
      for (const bad of ["{", "null", "[]", "5", { ...queryInput, question: 5 }, { ...queryInput, question: " " }, { question: "x", tables: [] }, { question: "x", tables: [{ name: "data", columns: "a" }] }]) {
        const res = await call(bad);
        assert.equal(res.status, 400, JSON.stringify(bad));
        assert.doesNotMatch((await res.json()).error, /JSON at position|Expected property|Unexpected/);
      }
      assert.equal(upstream.length, 0);
    });
    it("refuses other sites and requests that don't say where they are from", async () => {
      assert.equal((await call(queryInput, { origin: "https://evil.com" })).status, 403);
      assert.equal((await call(queryInput, { origin: null })).status, 403);
      assert.equal((await call(queryInput, { origin: null, headers: { "Sec-Fetch-Site": "cross-site" } })).status, 403);
      assert.equal(upstream.length, 0);
    });
    it("refuses oversized requests", async () => {
      const res = await call({ ...queryInput, question: "a".repeat(300 * 1024) });
      assert.equal(res.status, 413);
      assert.match((await res.json()).error, /too large/);
    });
    it("explains upstream trouble without leaking it", async () => {
      const cases = [
        [() => gemini(429, { error: { message: "SECRET" } }), 429, /quota/],
        [() => gemini(400, { error: { message: "SECRET" } }), 502, /couldn't answer/],
        [() => gemini(502, "<html>SECRET"), 502, /couldn't answer/],
        [() => gemini(200, {}), 502, /empty answer/],
        [() => { throw new TypeError("SECRET fetch failed"); }, 502, /reach the AI/],
        [() => { throw new DOMException("SECRET", "TimeoutError"); }, 504, /too long/],
      ];
      for (const [fake, status, message] of cases) {
        reply = fake;
        const res = await call(queryInput);
        const { error } = await res.json();
        assert.equal(res.status, status, error);
        assert.match(error, message);
        assert.doesNotMatch(error, /SECRET/);
      }
    });
  });
}

it("netlify: says when there is no key, and only takes POST", async () => {
  delete process.env.GEMINI_API_KEY;
  assert.equal((await hosts.netlify(queryInput)).status, 503);
  assert.equal((await hosts.netlify(null, { method: "GET" })).status, 405);
});

it("express: counts forwarded visitors only when told there is a proxy", async () => {
  const statuses = async (options) => {
    const app = createApp({ apiKey: "FAKE", allowedOrigins: [SITE], rateLimit: 1, ...options }).listen(0);
    await new Promise((resolve) => app.once("listening", resolve));
    const url = `http://localhost:${app.address().port}/api/query`;
    const out = [];
    for (const ip of ["1.1.1.1", "2.2.2.2"]) out.push((await realFetch(url, request(queryInput, { headers: { "X-Forwarded-For": ip } })[1])).status);
    app.close();
    return out;
  };
  assert.deepEqual(await statuses({}), [200, 429]);
  assert.deepEqual(await statuses({ trustProxy: 1 }), [200, 200]);
});

it("caps how much of each part reaches the prompt", () => {
  const long = "z".repeat(5000);
  const column = (i) => ({ name: `c${i}`, type: "string", uniqueCount: 1, samples: [long, long, long, long] });
  const prompt = buildPrompt("insights", {
    table: { name: "data", rowCount: 1, columns: Array.from({ length: 500 }, (_, i) => column(i)) },
    sampleRows: Array.from({ length: 50 }, () => Array(500).fill(long)),
    quality: { score: 1, issues: Array.from({ length: 100 }, () => ({ severity: "low", description: long })) },
  });
  assert.ok(prompt.length < 80_000, String(prompt.length));
  assert.throws(() => buildPrompt("query", { question: "a".repeat(1001), tables: [table] }), /1,000/);
});
