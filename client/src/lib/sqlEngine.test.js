import { describe, expect, it } from "vitest";
import { executeQuery } from "./sqlEngine.js";
import { parseSql, quoteIdent, toSql } from "./sqlParser.js";

const columns = ["id", "name", "region", "amount", "order_date", "order_from", "Unit Price"];
const rows = [
  ["1", "Ann", "West", "10", "2024-01-05", "web", "5"],
  ["2", "Bob", "East", "20", "2024-02-10", "store", "10"],
  ["3", "Cy", "West", "30", "2024-02-20", "FROM WHERE", "15"],
  ["4", "Di", "", "", "2024-03-01", "a.b*c", "null"],
  ["5", "O'Neil (NOT) a >= b", "east", "9", "", "50%", "7.5"],
].map((v) => Object.fromEntries(columns.map((c, i) => [c, v[i]])));

const run = (sql, options) => executeQuery(rows, columns, sql, options);
const ids = (where) => run(`SELECT id FROM data WHERE ${where}`).rows.map((r) => r.id).join("");

describe("WHERE", () => {
  it.each([
    ["region IS NULL", "4"],
    ["region IS NOT NULL", "1235"],
    ['"Unit Price" IS NULL', "4"],
    ["region = ''", "4"],
    ["region <> ''", "1235"],
    ["amount > 9", "123"],
    ["amount >= '9'", "1235"],
    ["order_date > '2024-02-10'", "34"],
    ["order_date <= '2/10/2024'", "12"],
    ["name < 'Bz'", "12"],
    ["region = 'WEST'", "13"],
    ["region != 'west'", "25"],
    ["NOT region = 'west'", "25"],
    ["NOT (region = 'West' OR amount = 20)", "5"],
    ["region = 'West' AND amount > 10 OR id = 5", "35"],
    ["region = 'West' AND (amount > 10 OR id = 5)", "3"],
    ["region IN ('West', 'East') AND id NOT IN (1, 2)", "35"],
    ["amount BETWEEN 10 AND 20 AND region = 'West'", "1"],
    ["amount NOT BETWEEN 10 AND 20", "35"],
    ["order_date BETWEEN '2024-02-01' AND '2024-02-29'", "23"],
    ["order_from LIKE 'a.b*%'", "4"],
    ["order_from LIKE 'axb%'", ""],
    ["name LIKE '_n_'", "1"],
    ["name NOT LIKE '%o%'", "134"],
    ["order_from = 'FROM WHERE'", "3"],
    ["name = 'O''Neil (NOT) a >= b'", "5"],
    ["amount + 5 > \"Unit Price\" * 2 + 4", "123"],
    ["TYPEOF(amount) = 'missing'", "4"],
    ["ABS(amount - 20) <= 10", "123"],
    ["`Unit Price` >= 10", "23"],
    ["data.ID = 2", "2"],
  ])("%s", (where, expected) => expect(ids(where)).toBe(expected));
});

describe("SELECT", () => {
  it("keeps the result shape", () => {
    expect(run("SELECT id, amount total FROM data LIMIT 1;")).toMatchObject({
      columns: ["id", "total"],
      rows: [{ id: "1", total: "10" }],
    });
    expect(run("select * from data").columns).toEqual(columns);
  });
  it("finds columns in any case and reports the real header", () => {
    expect(run('SELECT REGION, "unit price" FROM data LIMIT 1').rows).toEqual([{ region: "West", "Unit Price": "5" }]);
  });
  it("is not confused by keywords inside names or literals", () => {
    expect(run("SELECT order_from FROM data WHERE order_from = 'FROM WHERE'").rows).toHaveLength(1);
  });
  it("DISTINCT", () => {
    expect(run("SELECT DISTINCT region FROM data ORDER BY region").rows.map((r) => r.region)).toEqual(["East", "east", "West", null]);
  });
  it("keeps both columns when names repeat", () => {
    expect(run("SELECT id, id FROM data LIMIT 1").columns).toEqual(["id", "id_2"]);
  });
  it("returns columns for an empty result", () => {
    expect(run("SELECT * FROM data WHERE id = 99")).toMatchObject({ rows: [], columns });
  });
});

describe("aggregates", () => {
  it("groups, filters groups, sorts and limits", () => {
    expect(
      run("SELECT region, COUNT(*) AS n, SUM(amount) AS total FROM data GROUP BY region HAVING COUNT(*) > 1 ORDER BY total DESC LIMIT 5").rows
    ).toEqual([{ region: "West", n: 2, total: 40 }]);
  });
  it("HAVING can use an alias", () => {
    expect(run("SELECT region, SUM(amount) AS total FROM data GROUP BY region HAVING total < 10").rows).toEqual([{ region: "east", total: 9 }]);
  });
  it("counts text, distinct values and ignores missing ones", () => {
    expect(run("SELECT COUNT(*) a, COUNT(name) b, COUNT(region) c, COUNT(DISTINCT region) d, AVG(amount) e, MIN(order_date) f, MAX(name) g FROM data").rows)
      .toEqual([{ a: 5, b: 5, c: 4, d: 3, e: 17.25, f: "2024-01-05", g: "O'Neil (NOT) a >= b" }]);
  });
  it("no matching rows gives NULL, not a made-up zero", () => {
    expect(run("SELECT COUNT(*) n, SUM(amount) s, MIN(amount) m FROM data WHERE id = 99").rows).toEqual([{ n: 0, s: null, m: null }]);
  });
  it("keeps the default names", () => {
    expect(run("SELECT COUNT(*), SUM(amount), COUNT(DISTINCT region) FROM data").columns).toEqual(["count_*", "sum_amount", "count_distinct_region"]);
  });
  it("groups by an expression, an alias or a position", () => {
    const expected = [{ r: "east", n: 2 }, { r: "west", n: 2 }, { r: null, n: 1 }];
    for (const by of ["LOWER(TRIM(region))", "r", "1"]) {
      expect(run(`SELECT LOWER(TRIM(region)) AS r, COUNT(*) AS n FROM data GROUP BY ${by} ORDER BY r`).rows).toEqual(expected);
    }
  });
  it("DATE_TRUNC buckets dates", () => {
    const first = (unit) => run(`SELECT DATE_TRUNC('${unit}', order_date) AS d FROM data WHERE id = 3`).rows[0].d;
    expect(["year", "quarter", "month", "week", "day"].map(first)).toEqual(["2024-01-01", "2024-01-01", "2024-02-01", "2024-02-19", "2024-02-20"]);
  });
  it("sorts by an aggregate, missing values last", () => {
    expect(run("SELECT region FROM data GROUP BY region ORDER BY SUM(amount) DESC").rows.map((r) => r.region)).toEqual(["West", "East", "east", null]);
  });
});

describe("INNER JOIN", () => {
  const tables = {
    people: { columns: ["name", "Team"], rows: [{ name: "ann", Team: "A" }, { name: "Bob", Team: "B" }, { name: "Bob", Team: "C" }] },
  };
  it("matches rows, repeating them when the key repeats", () => {
    const sql = "SELECT d.id, p.team FROM data d INNER JOIN people AS p ON d.name = p.name ORDER BY p.team";
    expect(run(sql, { tables }).rows).toEqual([{ id: "1", Team: "A" }, { id: "2", Team: "B" }, { id: "2", Team: "C" }]);
  });
  it("SELECT * keeps both same-named columns", () => {
    expect(run("SELECT * FROM data JOIN people ON people.name = data.name", { tables }).columns).toEqual([...columns, "people.name", "Team"]);
  });
  it("explains ambiguous columns and unknown tables", () => {
    expect(() => run("SELECT name FROM data JOIN people ON data.name = people.name", { tables })).toThrow(/both tables/);
    expect(() => run("SELECT * FROM data JOIN nope ON data.id = nope.id", { tables })).toThrow(/Unknown table "nope"/);
  });
});

describe("clear errors instead of wrong answers", () => {
  it.each([
    ["DELETE FROM data", /Only SELECT/],
    ["SELECT * FROM data WHERE region", /needs a condition/],
    ["SELECT * FROM data WHERE region ~ 'x'", /Unexpected character/],
    ["SELECT * FROM data WHERE nope = 1", /Unknown column "nope"/],
    ['SELECT * FROM data WHERE region = "West"', /single quotes/],
    ["SELECT * FROM data WHERE region = NULL", /IS NULL/],
    ["SELECT * FROM data WHERE region = 'x", /never closed/],
    ["SELECT * FROM data WHERE id = 1 banana split", /Unexpected/],
    ["SELECT * FROM data WHERE SUM(amount) > 1", /HAVING/],
    ["SELECT name, COUNT(*) FROM data GROUP BY region", /GROUP BY/],
    ["SELECT CASE WHEN id = 1 THEN 2 END FROM data", /CASE is not supported/],
    ["SELECT SUM(amount) OVER (PARTITION BY id) FROM data", /Window functions are not supported/],
    ["SELECT * FROM data WHERE id IN (SELECT id FROM data)", /Subqueries are not supported/],
    ["SELECT * FROM (SELECT * FROM data)", /Subqueries are not supported/],
    ["SELECT * FROM data LEFT JOIN x ON a = b", /LEFT JOIN is not supported/],
    ["SELECT id FROM data UNION SELECT id FROM data", /UNION is not supported/],
    ["SELECT SOUNDEX(name) FROM data", /SOUNDEX is not supported/],
    ["SELECT * FROM data LIMIT many", /LIMIT/],
  ])("%s", (sql, message) => expect(() => run(sql)).toThrow(message));
  it("fails even when the table is empty", () => {
    expect(() => executeQuery([], ["a"], "SELECT b FROM data")).toThrow(/Unknown column/);
  });
});

describe("toSql", () => {
  it.each([
    `SELECT DISTINCT region AS r, "Unit Price" FROM data WHERE NOT (id = 1 OR id = 2) AND name LIKE 'O''%' ORDER BY r DESC LIMIT 3`,
    "SELECT region, COUNT(*) AS n FROM data WHERE amount - (id - 1) > -5 AND region IS NOT NULL GROUP BY region HAVING COUNT(*) > 0 ORDER BY n",
    "SELECT * FROM data WHERE id IN (1, 2) OR amount NOT BETWEEN 1 AND 15",
  ])("round-trips %s", (sql) => {
    expect(toSql(parseSql(sql))).toBe(sql);
    expect(run(toSql(parseSql(sql)))).toEqual(run(sql));
  });
  it("quotes only names that need it", () => {
    expect(["region", "Unit Price", "order", 'a"b', "2024"].map(quoteIdent)).toEqual(["region", '"Unit Price"', '"order"', '"a""b"', '"2024"']);
  });
});

describe("numbers and patterns", () => {
  const one = (expr, row = { a: "0.1", b: "0.2", t: "x" }) => executeQuery([row], Object.keys(row), `SELECT ${expr} AS v FROM data`).rows[0].v;
  it("rounds halves away from zero", () => {
    expect([one("ROUND(-2.5)"), one("ROUND(2.5)"), one("ROUND(1.005, 2)"), one("ROUND(-1.005, 2)")]).toEqual([-3, 3, 1.01, -1.01]);
  });
  it("keeps large whole numbers exact, and hides binary noise", () => {
    expect(one("a + 1", { a: "123456789012345" })).toBe(123456789012346);
    expect(one("a + b")).toBe(0.3);
    expect(executeQuery([{ a: "0.1", b: "0.2" }], ["a", "b"], "SELECT a FROM data WHERE a + b = 0.3").rows).toHaveLength(1);
    const tenths = Array.from({ length: 1000 }, () => ({ a: "0.1" }));
    expect(executeQuery(tenths, ["a"], "SELECT SUM(a) AS s, AVG(a) AS m FROM data").rows).toEqual([{ s: 100, m: 0.1 }]);
  });
  it("matches LIKE patterns in linear time", () => {
    const like = (t, pattern) => executeQuery([{ t }], ["t"], `SELECT t FROM data WHERE t LIKE '${pattern}'`).rows.length === 1;
    expect([like("Desk Lamp", "%lamp"), like("a.b", "a_b"), like("a\nb", "a%b"), like("😀x", "_x"), like("abcabc", "%abc"), like("ab", "a_b"), like("50%", "50%"), like("", "%")]).toEqual([true, true, true, true, true, false, true, false]);
    const started = performance.now();
    expect(like("a".repeat(5000), `${"%a".repeat(30)}%b`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });
});
