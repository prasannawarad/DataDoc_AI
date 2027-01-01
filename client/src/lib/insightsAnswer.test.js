import { expect, it } from "vitest";
import { cleanInsights, isEmptyReport } from "./insightsAnswer.js";

it("keeps a well-formed report", () => {
  const report = { summary: "ok", key_stats: [{ icon: "x", label: "Rows", value: "8" }], findings: ["a"], suggested_queries: ["b?"] };
  expect(cleanInsights(report)).toEqual({ ...report, advice: [] });
});

it("drops shapes the page can't show", () => {
  expect(
    cleanInsights({ summary: { a: 1 }, key_stats: [null, { label: "Rows", value: 8 }], findings: [{ title: "x" }, "a"], suggested_queries: "b?" })
  ).toEqual({ summary: "", key_stats: [{ icon: "", label: "Rows", value: "8" }], findings: ["a"], suggested_queries: [], advice: [] });
});

it("matches advice to the issues by number", () => {
  const [a, b] = [{ id: "a" }, { id: "b" }];
  const issue_advice = [{ issue: 2, explanation: "<b>why</b>", steps: ["1. do", 5] }, { issue: "1", steps: "no", explanation: "x" }, { issue: 2, explanation: "again" }, { issue: 9, explanation: "?" }, null];
  expect(cleanInsights({ issue_advice }, [a, b]).advice).toEqual([
    { issue: b, explanation: "why", steps: ["do"] },
    { issue: a, explanation: "x", steps: [] },
  ]);
});

it("keeps text between < and >", () => {
  expect(cleanInsights({ summary: "<strong>a</strong> < b and c > d" }).summary).toBe("a < b and c > d");
});

it("knows an answer with nothing in it", () => {
  for (const answer of [{}, null, { findings: [5], summary: 1 }]) expect(isEmptyReport(cleanInsights(answer))).toBe(true);
  expect(isEmptyReport(cleanInsights({ findings: ["a"] }))).toBe(false);
});
