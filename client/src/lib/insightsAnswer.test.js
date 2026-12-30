import { expect, it } from "vitest";
import { cleanInsights } from "./insightsAnswer.js";

it("keeps a well-formed report", () => {
  const report = { summary: "ok", key_stats: [{ icon: "x", label: "Rows", value: "8" }], findings: ["a"], suggested_queries: ["b?"] };
  expect(cleanInsights(report)).toEqual(report);
});

it("drops shapes the page can't show", () => {
  expect(
    cleanInsights({ summary: { a: 1 }, key_stats: [null, { label: "Rows", value: 8 }], findings: [{ title: "x" }, "a"], suggested_queries: "b?" })
  ).toEqual({ summary: "", key_stats: [{ icon: "", label: "Rows", value: "8" }], findings: ["a"], suggested_queries: [] });
});
