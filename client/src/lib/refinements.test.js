import { describe, expect, it } from "vitest";
import { getRefinements } from "./refinements.js";
import { executeQuery } from "./sqlEngine.js";
import { buildDataset } from "./dataset.js";
import { getSampleCustomersCsv, getSampleOrdersCsv, TOUR_QUESTIONS } from "./sampleData.js";

const orders = buildDataset(getSampleOrdersCsv(), "orders.csv");
const customers = buildDataset(getSampleCustomersCsv(), "customers.csv", "customers");
const run = (sql) => executeQuery(orders.rows, orders.columns, sql, { tables: { customers } });
const chips = (sql) => getRefinements({ sql, result: run(sql) }, orders.columnProfile);
const chip = (sql, label) => chips(sql).find((c) => c.label === label)?.sql;

const BY_REGION = "SELECT region AS r, SUM(revenue) AS total FROM data WHERE quantity > 1 GROUP BY region ORDER BY total DESC";

describe("every chip", () => {
  it.each([
    BY_REGION,
    ...TOUR_QUESTIONS.map((q) => q.sql),
    "SELECT * FROM data",
    'SELECT product, "Unit Price" FROM data ORDER BY "Unit Price"',
    "SELECT DISTINCT region FROM data",
    "SELECT DISTINCT * FROM data",
    "SELECT SUM(revenue) FROM data",
    "SELECT order_date, COUNT(*) FROM data GROUP BY order_date",
    "SELECT product, COUNT(*) FROM data GROUP BY 1 ORDER BY 2 DESC",
    "SELECT region, channel, COUNT(*) AS n FROM data GROUP BY region, channel HAVING n > 3 ORDER BY region, n DESC LIMIT 4",
    "SELECT customer_id, city FROM customers",
    ...orders.qualityReport.issues.flatMap((i) => [i.sql, i.viewSql]),
  ])("runs and changes the query: %s", (sql) => {
    const list = chips(sql);
    expect(new Set(list.map((c) => c.label)).size).toBe(list.length);
    for (const c of list) {
      expect(() => run(c.sql), c.sql).not.toThrow();
      expect(c.sql).not.toBe(sql);
    }
  });
});

describe("chips", () => {
  it("top 10 sorts by the measure when the query has no order", () => {
    expect(chip("SELECT product, revenue FROM data", "Top 10 by revenue")).toBe("SELECT product, revenue FROM data ORDER BY revenue DESC LIMIT 10");
    expect(chip(BY_REGION, "Top 10")).toBeUndefined(); // It has fewer than 10 rows.
  });
  it("changes the group-by everywhere it is used", () => {
    expect(chip(BY_REGION, "By channel")).toBe("SELECT channel, SUM(revenue) AS total FROM data WHERE quantity > 1 GROUP BY channel ORDER BY total DESC");
  });
  it("splits a single total", () => {
    const rows = run(chip("SELECT SUM(revenue) AS total FROM data", "By region")).rows;
    expect(rows[0]).toHaveProperty("region");
    expect(rows.length).toBeGreaterThan(1);
  });
  it("filters to the biggest value of another category", () => {
    expect(chip(BY_REGION, "Only channel: Online")).toBe(
      "SELECT region AS r, SUM(revenue) AS total FROM data WHERE quantity > 1 AND channel = 'Online' GROUP BY region ORDER BY total DESC"
    );
  });
  it("puts brackets around an OR before adding a filter", () => {
    expect(chip("SELECT * FROM data WHERE quantity = 1 OR quantity = 2", "Only region: West")).toContain("WHERE (quantity = 1 OR quantity = 2) AND region = 'West'");
  });
  it("changes the time grain", () => {
    const monthly = TOUR_QUESTIONS.find((q) => q.id === "monthly").sql;
    expect(run(chip(monthly, "By quarter")).rows).toHaveLength(4);
    expect(run(chip(monthly, "By quarter")).columns).toEqual(["quarter", "revenue"]);
    expect(run(chip("SELECT order_date, COUNT(*) FROM data GROUP BY order_date", "By month")).rows).toHaveLength(12);
  });
  it("flips the sort", () => {
    expect(chip(BY_REGION, "Lowest first")).toMatch(/ORDER BY total$/);
    expect(chip("SELECT product, revenue FROM data ORDER BY revenue", "Highest first")).toMatch(/ORDER BY revenue DESC$/);
  });
  it("offers nothing for SQL it can't read", () => {
    expect(getRefinements({ sql: "oops" }, [])).toEqual([]);
    expect(getRefinements(null, null)).toEqual([]);
  });
});
