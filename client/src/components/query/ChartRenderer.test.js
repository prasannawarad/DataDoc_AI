import { expect, it } from "vitest";
import { buildChart } from "./ChartRenderer.jsx";

it("hands Plotly escaped text, so data can't become links or markup", () => {
  const evil = '<a href="https://evil.com">x</a>&amp;';
  const [traces, layout] = buildChart({ rows: [{ x: evil, y: "$1,100" }, { x: null, y: "" }] }, "bar", { x_column: "x", y_column: "y", title: evil });
  const safe = '&lt;a href="https://evil.com"&gt;x&lt;/a&gt;&amp;amp;';
  expect(traces[0].x).toEqual([safe, "(blank)"]);
  expect(traces[0].y).toEqual([1100, null]);
  expect(layout.title.text).toBe(safe);
});
