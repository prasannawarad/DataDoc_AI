import { describe, expect, it } from "vitest";
import { buildDataset, readCsvText } from "./dataset.js";
import { executeQuery } from "./sqlEngine.js";
import { suggestJoinKeys } from "./joinKeys.js";

const load = (text) => buildDataset(text, "f.csv");
const run = (d, sql, tables) => executeQuery(d.rows, d.columns, sql, { tables }).rows;
const issue = (d, type) => d.qualityReport.issues.find((i) => i.issue === type);
const profile = (d, column) => d.columnProfile.find((p) => p.column === column);
const list = (header, make, n = 40) => [header, ...Array.from({ length: n }, (_, i) => make(i))].join("\n");

describe("rows that don't fit the header", () => {
  it("keeps cells beyond the header and reports the lines", () => {
    const d = load("name,city\nSmith, John,Dallas\nAna,Austin\nLee, Bo,Waco,TX\n");
    expect(d.columns).toEqual(["name", "city", "extra_1", "extra_2"]);
    expect(d.rows[2]).toEqual({ name: "Lee", city: "Bo", extra_1: "Waco", extra_2: "TX" });
    const found = issue(d, "extra_cells");
    expect(found.description).toMatch(/^2 rows have more cells than the header \(lines 2, 4\)/);
    expect(run(d, found.viewSql)).toHaveLength(2);
    expect(found.sql).toBe(found.viewSql); // No automatic fix.
    expect(d.qualityReport.score).toBeLessThan(100);
    expect(d.qualityReport.issues.some((i) => i.issue === "missing" && /^extra_/.test(i.column))).toBe(false);
  });
  it("reports short rows", () => {
    const d = load("a,b,c\n1,2,3\n4\n\n5,6\n");
    expect(issue(d, "short_rows").description).toMatch(/^2 rows have fewer cells than the header \(lines 3, 5\)/);
    expect(d.qualityReport.score).toBeLessThan(100);
  });
  it("never drops a cell, however long the row", () => {
    const d = load(`a\n${Array.from({ length: 50 }, (_, i) => `v${i}`).join(",")}\nx,y`);
    expect(d.columns.length).toBeLessThan(15);
    expect(Object.values(d.rows[0]).join(",")).toContain("v48,v49");
  });
  it("ignores trailing commas with nothing in them", () => {
    expect(load("a,b\n1,2,\n3,4,").qualityReport.score).toBe(100);
  });
});

describe("delimiters", () => {
  it.each([[";", "semicolon"], ["\t", "tab"], ["|", "pipe"]])("finds %j and says so", (mark, name) => {
    const d = load(`a,x${mark}b\n"1${mark}0"${mark}2\n3${mark}4\n`);
    expect(d.columns).toEqual(["a,x", "b"]);
    expect(d.rows[0]).toEqual({ "a,x": `1${mark}0`, b: "2" });
    expect(d.notes.join()).toContain(name);
  });
  it("stays with commas, quietly", () => {
    const d = load('a,b\n"x;y;z",1\n"p|q",2');
    expect([d.columns, d.notes]).toEqual([["a", "b"], []]);
  });
  it("obeys Excel's sep= line", () => expect(load("sep=;\na;b\n1;2").columns).toEqual(["a", "b"]));
  it("reads decimal commas in a semicolon file", () => {
    const d = load("price;n\n2,5;1\n1.234,50;2\n1,125;3");
    expect(d.columnTypes.price).toBe("number");
    expect(run(d, "SELECT SUM(price) AS s FROM data")).toEqual([{ s: 1238.125 }]);
    expect(d.notes.join()).toMatch(/decimal comma/i);
  });
});

describe("numbers with separators and currency signs", () => {
  const d = load(list("amount,plain", (i) => `"${i % 4 ? 900 + i : `$1,${100 + i}.50`}",${i}`));
  it("are numbers everywhere", () => {
    expect(d.columnTypes.amount).toBe("number");
    expect(issue(d, "type_mismatch")).toBeUndefined();
    const total = Array.from({ length: 40 }, (_, i) => (i % 4 ? 900 + i : 1100.5 + i)).reduce((a, b) => a + b);
    expect(run(d, "SELECT SUM(amount) AS s, COUNT(*) AS n FROM data WHERE amount > 0")).toEqual([{ s: total, n: 40 }]);
    expect(profile(d, "amount")).toMatchObject({ role: "currency", max: 1136.5 });
  });
  it("warns when a column mixes currencies", () => {
    expect(profile(load('v\n$5\n€6.5\n$5'), "v").reason).toMatch(/more than one currency/);
  });
});

describe("dates", () => {
  it("reads a day-first column as dates when any day is above 12", () => {
    const d = load(list("when,n", (i) => `${String(1 + (i % 28)).padStart(2, "0")}/${String(1 + (i % 12)).padStart(2, "0")}/2024,${i}`));
    expect(d.columnTypes.when).toBe("date");
    expect(d.rows[13].when).toBe("2024-02-14");
    expect(profile(d, "when").reason).toMatch(/day first/);
    expect(d.notes.join()).toMatch(/"when".*day first/);
  });
  it("keeps the time, and reads dots and dashes", () => {
    expect(load("t\n25/12/2024 14:30\n01/02/2024 09:00").rows.map((r) => r.t)).toEqual(["2024-12-25 14:30", "2024-02-01 09:00"]);
    expect(load("t\n25.12.2024\n01.02.2024").rows[1].t).toBe("2024-02-01");
    expect(load("due date\n25-12-24\n01-02-24").columnTypes["due date"]).toBe("date");
  });
  it("says when it had to assume month first", () => {
    const d = load("t\n01/02/2024\n03/04/2024");
    expect(d.rows[0].t).toBe("01/02/2024");
    expect(profile(d, "t").reason).toMatch(/could be day first.*month first/);
  });
  it("month-first dates need no note", () => {
    const d = load("t\n01/25/2024\n03/04/2024");
    expect(d.notes).toEqual([]);
    expect(profile(d, "t").reason).not.toMatch(/first/);
  });
});

describe("codes", () => {
  it("columns named like codes or years are not for adding up", () => {
    const d = load(list("ID,Customer ID,SKU,Postal Code,ZIP,Year,Amount", (i) => `${i * 7 + 3},${100 + (i % 9)},${5000 + (i % 20)},${42420 + (i % 5)},${90036 + (i % 4)},${2018 + (i % 6)},${i * 3.5}`));
    const roles = Object.fromEntries(d.columnProfile.map((p) => [p.column, p.role]));
    expect(roles).toEqual({ ID: "primary_key", "Customer ID": "identifier", SKU: "identifier", "Postal Code": "identifier", ZIP: "identifier", Year: "categorical", Amount: "currency" });
    expect(profile(d, "Year").reason).toMatch(/year/i);
    expect(profile(d, "ZIP").topValues.length).toBeGreaterThan(0);
  });
  it("leading zeros keep a column text, and joins compare it exactly", () => {
    const d = load("zip,n\n02139,1\n90036,2\n2139,3\n");
    expect(d.columnTypes.zip).toBe("string");
    expect(issue(d, "type_mismatch")).toBeUndefined();
    const b = buildDataset("zip,city\n02139,Cambridge\n90036,LA\n", "b.csv", "b");
    expect(run(d, "SELECT data.n FROM data INNER JOIN b ON data.zip = b.zip ORDER BY 1", { b }).map((r) => r.n)).toEqual(["1", "2"]);
    expect(suggestJoinKeys({ ...d, name: "data" }, b)[0].joinedRows).toBe(2);
    expect(run(d, "SELECT n FROM data WHERE zip = '02139'")).toHaveLength(1);
    expect(run(d, "SELECT n FROM data WHERE zip = 02139")).toHaveLength(2); // A bare number compares by value.
  });
  it("a valid ID column costs nothing", () => {
    expect(load(list("order_id,uuid,city", (i) => `ORD-${i},a${i}b,${i % 2 ? "X" : "Y"}`)).qualityReport).toMatchObject({ score: 100, issues: [] });
    expect(issue(load(list("remark", (i) => `remark number ${i}`)), "high_cardinality")).toBeDefined();
  });
});

describe("readCsvText", () => {
  const bytes = (...parts) => Uint8Array.from(parts.flat()).buffer;
  const utf16 = (s) => [...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]);
  const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
  it("reads UTF-8, UTF-16 and old Windows text", () => {
    expect(readCsvText(new TextEncoder().encode("a\nJosé").buffer)).toEqual({ text: "a\nJosé", notes: [] });
    expect(readCsvText(bytes([0xff, 0xfe], utf16("a,b\n1,é"))).text).toBe("a,b\n1,é");
    expect(readCsvText(bytes(utf16("a,b\n1,2"))).text).toBe("a,b\n1,2");
    const old = readCsvText(bytes(ascii("name\nJos"), [0xe9]));
    expect(old.text).toBe("name\nJosé");
    expect(old.notes.join()).toMatch(/Windows/);
  });
  it("refuses files that aren't text", () => {
    expect(() => readCsvText(bytes(ascii("PK"), [3, 4, 0, 0, 1, 2]))).toThrow(/Excel/);
    expect(() => readCsvText(bytes([1, 0, 0, 0, 7, 0, 0, 9]))).toThrow(/isn't text/);
  });
});
