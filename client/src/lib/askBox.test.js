import { describe, expect, it } from "vitest";
import { boxMode, closestColumn, sqlHelp } from "./askBox.js";
import { executeQuery } from "./sqlEngine.js";

it("says where the text in the box will go", () => {
  const mode = (text) => boxMode(text, ["data", "customers"]);
  expect(["", "  \n"].map(mode)).toEqual(["empty", "empty"]);
  expect(["SELECT * FROM data", "select a\nfrom customers c"].map(mode)).toEqual(["sql", "sql"]);
  expect(["SELECT", "SELECT * FROM dta", "WITH x AS (SELECT 1)", "DELETE FROM data"].map(mode)).toEqual(Array(4).fill("almost"));
  expect(["Which region sells most?", "update me on sales", "with which orders?"].map(mode)).toEqual(Array(3).fill("question"));
});

describe("sqlHelp", () => {
  const columns = ["region", "Unit Price", "revenue"];
  const row = { region: "West", "Unit Price": "5", revenue: "10" };
  const help = (sql) => {
    try {
      executeQuery([row], columns, sql);
    } catch (err) {
      return sqlHelp(err.message, sql, columns);
    }
    throw new Error("The SQL should have failed");
  };
  it("offers the column that was meant, and the changed SQL runs", () => {
    for (const sql of ["SELECT regoin FROM data WHERE region != 'regoin'", "SELECT unitprice FROM data", 'SELECT "Revenu" FROM data']) {
      const { fix } = help(sql);
      expect(executeQuery([row], columns, fix.sql).rows).toHaveLength(1);
    }
    expect(help("SELECT regoin FROM data WHERE region != 'regoin'").fix.sql).toBe("SELECT region FROM data WHERE region != 'regoin'");
  });
  it("lists the columns when nothing is close", () => {
    expect(help("SELECT zebra FROM data")).toEqual({ problem: 'Unknown column "zebra".', hint: 'The columns are region, "Unit Price", revenue.' });
    expect(closestColumn("x", ["a", "b"])).toBeUndefined(); // Any letter would be one letter off.
    expect(closestColumn("??", ["a"])).toBeUndefined();
  });
  it("has a hint for the usual mistakes", () => {
    expect(help("SELECT region, COUNT(*) FROM data").hint).toMatch(/GROUP BY/);
    expect(help("SELECT * FROM data LEFT JOIN x ON a = b").hint).toMatch(/What works/);
    expect(help("SELECT * FROM data WHERE").hint).toMatch(/The order is/);
    expect(help("SELECT * FROM data INNER JOIN x ON data.region = x.region").hint).toMatch(/called data/);
  });
});
