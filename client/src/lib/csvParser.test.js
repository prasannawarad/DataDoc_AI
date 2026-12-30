import { describe, expect, it } from "vitest";
import { parseCSV } from "./csvParser.js";
import { inferColumnTypes, generateSchemaDescription } from "./schemaInference.js";
import { toDate } from "./values.js";

describe("parseCSV", () => {
  it("handles CRLF, BOM, escaped quotes, and commas and newlines inside quotes", () => {
    const { columns, rows } = parseCSV('\uFEFFid,note\r\n1,"He said ""hi"", twice"\r\n\r\n2,"line one\nline two"\r\n');
    expect(columns).toEqual(["id", "note"]);
    expect(rows).toEqual([
      { id: "1", note: 'He said "hi", twice' },
      { id: "2", note: "line one\nline two" },
    ]);
  });
  it("names blank headers and numbers repeated ones", () => {
    expect(parseCSV("a,,a,a_2\n1,2,3,4").columns).toEqual(["a", "column_2", "a_3", "a_2"]);
  });
  it("drops the empty column a trailing comma makes", () => {
    expect(parseCSV("a,b,\n1,2,\n3,4,").columns).toEqual(["a", "b"]);
  });
  it("keeps spaces only inside quotes, and stray quotes mid-cell", () => {
    expect(parseCSV('a,b,c\n x ," y ",5" pipe').rows[0]).toEqual({ a: "x", b: " y ", c: '5" pipe' });
  });
  it("fills short rows and reads old Mac line endings", () => {
    expect(parseCSV("a,b\r1\r2,3").rows).toEqual([{ a: "1", b: "" }, { a: "2", b: "3" }]);
  });
  it("explains bad files", () => {
    expect(() => parseCSV("a,b\n")).toThrow(/at least a header/);
    expect(() => parseCSV('a,b\n1,2\n3,"oops\n4,5')).toThrow(/line 3/);
  });
});

describe("column types", () => {
  const type = (...values) => inferColumnTypes(values.map((v) => ({ c: v })), ["c"]).c;
  it("doesn't mistake labels for dates", () => {
    expect(type("Item 1", "Item 2", "Item 3")).toBe("string");
    expect(type("Room 2001", "May was good")).toBe("string");
  });
  it("finds dates and numbers, ignoring missing cells", () => {
    expect(type("2024-01-05", "null", "2024-02-05 10:30")).toBe("date");
    expect(type("1/5/2024", "Jan 5, 2024", "5-Jan-2024")).toBe("date");
    expect(type("1", "null", "", "2")).toBe("number");
    expect(type("", "null")).toBe("string");
  });
  it("rejects impossible dates", () => {
    expect(["2024-02-31", "13/45/2024", "2024-01-01 25:00"].map(toDate)).toEqual([null, null, null]);
    expect(toDate("1/5/2024 2:30 PM")).toBe(Date.UTC(2024, 0, 5, 14, 30));
  });
  it("describes columns the way SQL must write them", () => {
    const text = generateSchemaDescription(["Unit Price"], { "Unit Price": "number" }, [{ "Unit Price": "5" }], "orders");
    expect(text).toContain('Table: "orders" with 1 rows');
    expect(text).toContain('- "Unit Price" (number, 1 unique values');
  });
});
