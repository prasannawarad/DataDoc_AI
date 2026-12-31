/** The rule these tests hold: never rewrite a cell on a guess. Convert on clear evidence, otherwise keep the text and say so. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDataset } from "./dataset.js";
import { executeQuery } from "./sqlEngine.js";
import { openCsv } from "./openCsv.js";
import { queryPayload } from "./aiPayload.js";
import { buildPrompt } from "../../../server/src/prompts.js";

const load = (text, options) => buildDataset(text, "f.csv", "data", [], options);
const run = (d, sql) => executeQuery(d.rows, d.columns, sql);
const cells = (d, column) => d.rows.map((r) => r[column]);
const notes = (d) => d.notes.join("\n");
const issue = (d, type) => d.qualityReport.issues.find((i) => i.issue === type);
const list = (header, make, n = 40) => [header, ...Array.from({ length: n }, (_, i) => make(i))].join("\n");

describe("choosing the delimiter", () => {
  it.each([
    ["name;price, EUR\nlamp;1,5\nmug;2,5\npen;0,9", ["name", "price, EUR"]],
    ["city, state;pop;area\nDallas, TX;1;2\nWaco, TX;3;4", ["city, state", "pop", "area"]],
  ])("a comma loses a tie, and the page says commas fit too", (text, columns) => {
    const d = load(text);
    expect(d.columns).toEqual(columns);
    expect(d.delimiter).toBe(";");
    expect(notes(d)).toMatch(/commas would fit too.*Split by/);
  });
  it("can be told which one to use", () => {
    const d = load("name;price, EUR\nlamp;1,5\nmug;2,5", { delimiter: "," });
    expect(d.columns).toEqual(["name;price", "EUR"]);
    expect(notes(d)).not.toMatch(/fit too/);
    expect(load("sep=;\na;b\n1;2", { delimiter: ";" }).columns).toEqual(["a", "b"]);
  });
});

describe("1,125: a thousand, or one and a bit", () => {
  it("stays text when nothing in the file tells", () => {
    const d = load("item;kg\na;1,125\nb;2,750\nc;3,500");
    expect(cells(d, "kg")).toEqual(["1,125", "2,750", "3,500"]);
    expect(notes(d)).toMatch(/"kg": "1,125" could be 1.125 or 1125, so it is kept as text/);
  });
  it("follows the other columns of the file", () => {
    expect(cells(load("kg;price\n1,125;2,5\n2,750;3,99"), "kg")).toEqual(["1.125", "2.750"]);
    const thousands = load("units;price\n1,125;2.5\n2,750;3.99");
    expect(cells(thousands, "units")).toEqual(["1125", "2750"]);
    expect(notes(thousands)).toMatch(/"units".*"1,125" is 1125.*other columns/);
  });
  it("says how 1.125 is read, and follows the other columns there too", () => {
    const alone = load("item;eur\na;1.125\nb;2.750");
    expect(cells(alone, "eur")).toEqual(["1.125", "2.750"]);
    expect(notes(alone)).toMatch(/"eur": "1.125" is read as 1.125, not 1125/);
    expect(cells(load("eur;kg\n1.125;2,5\n2.750;0,5"), "eur")).toEqual(["1125", "2750"]);
  });
});

describe("thousands separators", () => {
  it("are removed when the column shows them", () => {
    const d = load('amt\n900\n"1,100"\n"$1,200.50"');
    expect(cells(d, "amt")).toEqual(["900", "1100", "$1200.50"]);
    expect(notes(d)).toMatch(/"amt".*"1,100" is 1100/);
    expect(cells(load('price\n"250,000"\n"325,000"'), "price")).toEqual(["250000", "325000"]);
  });
  it("a list of codes isn't a number", () => {
    const d = load('tags\n"101,201"\n"102,202"\n103');
    expect(cells(d, "tags")).toEqual(["101,201", "102,202", "103"]);
    expect(run(d, "SELECT SUM(tags) AS s FROM data WHERE tags LIKE '%,%'").rows).toEqual([{ s: null }]);
    expect(notes(d)).toMatch(/"tags": "101,201" could be one number or a list, so it is kept as text/);
  });
});

describe("dates", () => {
  it.each([["version", ["1.1.10", "2.3.11", "4.10.12"]], ["part", ["10-1-20", "11-2-21", "15-3-22"]], ["part", ["13-02-9999", "14-02-9999"]]])("leaves codes in %s alone", (name, values) => {
    const d = load([name, ...values].join("\n"));
    expect(cells(d, name)).toEqual(values);
    expect(d.columnTypes[name]).toBe("string");
  });
  it("reads short dotted dates when the name says date and every value fits", () => {
    expect(cells(load("order_date\n25.12.24\n01.02.24"), "order_date")).toEqual(["2024-12-25", "2024-02-01"]);
    expect(cells(load("order_date\n25.12.24\n01.02.24\nsoon"), "order_date")[0]).toBe("25.12.24");
  });
  it("doesn't rewrite when the order is a guess", () => {
    const d = load("t\n03.04.2024\n05.06.2024");
    expect(cells(d, "t")).toEqual(["03.04.2024", "05.06.2024"]);
    expect(notes(d)).toMatch(/"t": 03.04.2024 could be day first or month first, so it is kept as text/);
  });
  it("warns about both orders in one column, and leaves it", () => {
    const d = load("d,n\n13/02/2024,1\n02/13/2024,2\n03/04/2024,3");
    expect(cells(d, "d")).toEqual(["13/02/2024", "02/13/2024", "03/04/2024"]);
    expect(d.columnTypes.d).toBe("string");
    expect(issue(d, "mixed_date_order")).toMatchObject({ severity: "high", column: "d", affectedRows: 3 });
    expect(issue(d, "mixed_date_order").description).toMatch(/13\/02\/2024.*02\/13\/2024/);
    expect(run(d, issue(d, "mixed_date_order").viewSql).rows).toHaveLength(3);
  });
});

describe("leading zeros", () => {
  it("one stray zero is an issue, not a new type", () => {
    const d = load(list("revenue,x", (i) => `${i === 39 ? "0100" : 100 + i},a${i}`));
    expect(d.columnTypes.revenue).toBe("number");
    const found = issue(d, "leading_zero");
    expect(found).toMatchObject({ severity: "low", affectedRows: 1 });
    expect(run(d, found.viewSql).rows).toEqual([{ revenue: "0100", x: "a39" }]);
  });
  it("a few zeros among codes of one length are codes", () => {
    expect(load("area\n02139\n90036\n10001\n60601").columnTypes.area).toBe("string");
  });
  it("MIN and MAX keep the code", () => {
    const d = load("zip\n10001\n00501\n90036");
    expect(run(d, "SELECT MIN(zip) AS lo, MAX(zip) AS hi FROM data").rows).toEqual([{ lo: "00501", hi: "90036" }]);
  });
});

it("different currencies are never equal", () => {
  const d = load("p\n$5\n€5\n$5.00");
  const count = (sql) => run(d, sql).rows.length;
  expect(count("SELECT p FROM data WHERE p = '$5'")).toBe(2);
  expect(count("SELECT p FROM data WHERE p != '€5'")).toBe(2);
  expect(count("SELECT p FROM data WHERE p <= '€5'")).toBe(1);
  expect(count("SELECT p FROM data WHERE p = 5")).toBe(3); // A bare number compares by value.
  expect(count("SELECT a.p FROM data a INNER JOIN data b ON a.p = b.p")).toBe(5);
});

it("results remember the column a value came from", () => {
  const d = load("year,n\n2023,1\n2024,2");
  const { sourceColumns } = run(d, "SELECT MAX(year) AS y, year AS z, SUM(n) AS s FROM data GROUP BY year");
  expect(sourceColumns).toEqual({ y: "year", z: "year" });
});

it("a wide file sends only the columns the server uses, and the prompt says how many there are", () => {
  const header = Array.from({ length: 700 }, (_, i) => `c${i}`);
  const payload = queryPayload("How many?", [{ ...load(`${header}\n${header}`), name: "data" }]);
  expect(payload.tables[0].columns).toHaveLength(60);
  expect(buildPrompt("query", payload)).toMatch(/700 columns[\s\S]*and 640 more/);
});

describe("when the worker fails", () => {
  afterEach(() => vi.unstubAllGlobals());
  const file = { name: "a.csv", arrayBuffer: async () => new ArrayBuffer(1) };
  const failing = (ready) => class {
    terminate() {}
    postMessage() {
      if (ready) this.onmessage({ data: { ready } });
      this.onerror({});
    }
  };
  it("tells a script that didn't load from a lack of memory", async () => {
    vi.stubGlobal("Worker", failing(false));
    await expect(openCsv(file)).rejects.toThrow(/part of the app didn't load/);
    vi.stubGlobal("Worker", failing(true));
    await expect(openCsv(file)).rejects.toThrow(/memory/);
  });
});
