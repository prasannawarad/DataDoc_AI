import { expect, it } from "vitest";
import { buildChart, chartKind, readable } from "./chart.js";

const result = (...cells) => ({ columns: ["x", "y"], rows: cells.map(([x, y]) => ({ x, y })) });
const config = { x_column: "x", y_column: "y" };
const draw = (type, options, ...cells) => buildChart(result(...cells), type, config, options);

it("hands Plotly escaped text, so data can't become links or markup", () => {
  const evil = '<a href="https://evil.com">x</a>&amp;';
  const safe = '&lt;a href="https://evil.com"&gt;x&lt;/a&gt;&amp;amp;';
  for (const type of ["bar", "pie", "line", "scatter"]) {
    const [traces, layout] = draw(type, { width: 900 }, [evil, "$1100"], ["b", 5]);
    expect(traces[0].hovertext[0]).toBe(`${safe}<br><b>1,100</b>`);
    expect(JSON.stringify([traces, layout])).not.toMatch(/<a|<\/a/);
  }
  const [, layout] = buildChart({ columns: [evil, "y"], rows: [{ [evil]: 1, y: 2 }] }, "scatter", { x_column: evil, y_column: "y" });
  expect(layout.xaxis.title.text).not.toMatch(/</);
});

it("bars carry their name and value, blanks and repeated names included", () => {
  const [[bars], layout] = draw("bar", {}, ["West", "$1100"], ["West", 2.5], [null, ""]);
  expect(bars.x).toEqual([1100, 2.5, null]);
  expect(bars.text).toEqual(["1,100", "2.5", "no value"]);
  expect(layout.yaxis.ticktext.map((t) => t.trim())).toEqual(["West", "West", "(blank)"]);
  expect(new Set(bars.y).size).toBe(3);
});

it("long names are cut in the middle, and many bars are cut to the first ones", () => {
  const many = Array.from({ length: 40 }, (_, i) => [`${"long name ".repeat(9)}${i}`, i]);
  const [[bars], layout] = draw("bar", { width: 300 }, ...many);
  expect(bars.x).toHaveLength(12);
  expect(layout.yaxis.ticktext[11].trim()).toMatch(/^long name…ame 11$/);
  expect(draw("bar", { maxBars: Infinity }, ...many)[0][0].x).toHaveLength(40);
});

it("a pie needs a few parts of a whole", () => {
  const parts = (n, value = 1) => result(...Array.from({ length: n }, (_, i) => [`p${i}`, value]));
  expect(chartKind(parts(4), "pie", config)).toBe("pie");
  for (const r of [parts(7), parts(3, -1), parts(3, "x")]) expect(chartKind(r, "pie", config)).toBe("bar");
  expect(draw("pie", {}, ["a", 1], ["b", 2])[0][0].values).toEqual([1, 2]);
});

it("a line puts dates, numbers and names where they belong", () => {
  expect(draw("line", {}, ["2024-01", 1], ["Mar 1, 2024", 2])[0][0].x[1]).toBe("2024-03-01T00:00:00.000Z");
  expect(draw("line", {}, ["1", 1], ["30", 2])[0][0].x).toEqual([1, 30]);
  expect(draw("line", {}, ["Mon", 1], ["Tue", 2])[1].xaxis.ticktext).toEqual(["Mon", "Tue"]);
});

it("names read as words", () => {
  expect(readable("avg_order by clean_region")).toBe("Avg order by clean region");
  expect(readable("")).toBe("");
});
