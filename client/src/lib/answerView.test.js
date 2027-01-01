import { expect, it } from "vitest";
import { asFigures, chartPlace, whyNothing } from "./answerView.js";
import { executeQuery } from "./sqlEngine.js";

const rows = [{ region: "West", n: "1" }, { region: "East", n: "" }];
const run = (sql) => executeQuery(rows, ["region", "n"], sql);

it("shows one row of calculated values as figures", () => {
  expect(asFigures(run("SELECT COUNT(*) AS c, MAX(n) AS m FROM data"))).toEqual([{ column: "c", value: 2 }, { column: "m", value: 1 }]);
  expect(asFigures(run("SELECT MAX(region) AS r FROM data"))).toEqual([{ column: "r", value: "West" }]);
  expect(asFigures(run("SELECT SUM(n) AS s FROM data WHERE region = 'x'"))).toEqual([{ column: "s", value: null }]);
  expect(asFigures(run("SELECT * FROM data LIMIT 1"))).toBeNull(); // A row of the file.
  expect(asFigures(run("SELECT region FROM data"))).toBeNull();
  expect(asFigures({ columns: ["t"], rows: [{ t: "x".repeat(200) }] })).toBeNull();
});

it("a chart leads only where the result is about it", () => {
  const entry = (columns, cells) => ({
    chart_type: "bar", chart_config: { x_column: "a", y_column: "b" },
    result: { columns, rows: cells.map((c) => Object.fromEntries(columns.map((k, i) => [k, c[i]]))) },
  });
  expect(chartPlace(entry(["a", "b"], [["x", 1], ["y", 2]]))).toBe("beside");
  expect(chartPlace(entry(["a", "b", "c", "d"], [["x", 1, 1, 1], ["y", 2, 1, 1]]))).toBe("on demand");
  expect(chartPlace(entry(["a", "b"], [["x", "p"], ["y", "q"]]))).toBeNull(); // No numbers.
  expect(chartPlace({ ...entry(["a", "b"], [["x", 1], ["y", 2]]), chart_type: "table", chart_config: {} })).toBeNull();
});

it("offers the values of the filtered column when nothing matches", () => {
  const found = whyNothing("SELECT * FROM data WHERE n > 5 AND region = 'Wst'");
  expect(found.column).toBe("region");
  expect(run(found.sql).rows).toHaveLength(2);
  for (const sql of ["SELECT * FROM data", "SELECT * FROM data WHERE n > 5", "nonsense"]) expect(whyNothing(sql)).toBeNull();
});
