import { expect, it } from "vitest";
import { average, columnLetter, histogram, topNames } from "./distribution.js";

it("counts every number once, and marks the steps that hold only outliers", () => {
  const bins = histogram(["1", "2", "2", "x", "", "100"], "number", { low: -50, high: 50 });
  expect(bins).toHaveLength(16);
  expect(bins.map((b) => b.count).filter(Boolean)).toEqual([3, 1]);
  expect(bins.map((b) => b.isOdd).lastIndexOf(true)).toBe(15);
  expect(bins.filter((b) => b.isOdd)).toHaveLength(1);
});

it("gives small whole numbers a step each", () => {
  expect(histogram(["1", "1", "3"], "number").map((b) => b.count)).toEqual([2, 0, 1]);
});

it("reads dates, and has nothing to draw for one value", () => {
  expect(histogram(["2024-01-01", "2024-12-31", "2024-12-31"], "date").at(-1).count).toBe(2);
  expect(histogram(["5", "5"], "number")).toBeNull();
  expect(histogram(["", "x"], "number")).toBeNull();
});

it("adds the rest up in one line", () => {
  const topValues = [5, 4, 3, 2, 1].map((count, i) => ({ value: `v${i}`, count }));
  expect(topNames({ topValues, distinctCount: 9, missingCount: 2 }, 30)).toEqual({ names: topValues.slice(0, 4), others: { values: 5, count: 14 } });
  expect(topNames({ topValues, distinctCount: 5, missingCount: 0 }, 15)).toEqual({ names: topValues, others: null });
});

it("averages the numbers, and letters columns like a spreadsheet", () => {
  expect(average(["1", "3", "", "x"])).toBe(2);
  expect([0, 25, 26, 51, 52, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
});

it("draws a range that is larger than the largest number", () => {
  const bins = histogram(["1.5e308", "-1.5e308", "0"], "number");
  expect(bins.map((b) => b.count).filter(Boolean)).toEqual([1, 1, 1]);
  expect([bins[0].count, bins.at(-1).count]).toEqual([1, 1]);
});
