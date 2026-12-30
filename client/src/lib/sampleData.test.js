import { describe, expect, it } from "vitest";
import { buildDataset, tableNameFromFile } from "./dataset.js";
import { getSampleCustomersCsv, getSampleOrdersCsv, SAMPLE_CUSTOMERS_FILE_NAME, TOUR_QUESTIONS } from "./sampleData.js";
import { executeQuery } from "./sqlEngine.js";

const orders = buildDataset(getSampleOrdersCsv(), "orders.csv");
const customers = buildDataset(getSampleCustomersCsv(), SAMPLE_CUSTOMERS_FILE_NAME, tableNameFromFile(SAMPLE_CUSTOMERS_FILE_NAME));
const run = (sql) => executeQuery(orders.rows, orders.columns, sql, { tables: { [customers.name]: customers } });

describe("sample data", () => {
  it("is the same every time", () => {
    expect(getSampleOrdersCsv()).toBe(getSampleOrdersCsv());
    expect([orders.rows.length, customers.rows.length]).toEqual([204, 40]);
  });
  it("contains exactly the planted problems", () => {
    const found = orders.qualityReport.issues.map((i) => `${i.issue}:${i.column}`).sort();
    expect(found).toEqual([
      "duplicates:*", "high_cardinality:order_id", "inconsistent_categories:region", "missing:channel", "missing:region",
      "outlier:Unit Price", "outlier:revenue", "type_mismatch:quantity",
    ]);
    expect(orders.qualityReport.issues.find((i) => i.issue === "duplicates").affectedRows).toBe(4);
    for (const i of orders.qualityReport.issues) expect([run(i.sql), run(i.viewSql)].every((r) => r.rows.length)).toBe(true);
  });
  it("has a clean customers table, apart from its unique columns", () => {
    expect(new Set(customers.qualityReport.issues.map((i) => i.issue))).toEqual(new Set(["high_cardinality"]));
  });
});

describe("guided tour", () => {
  it("has five questions", () => expect(TOUR_QUESTIONS).toHaveLength(5));
  it.each(TOUR_QUESTIONS.map((q) => [q.id, q]))("%s runs without AI and its chart columns exist", (_, q) => {
    const result = run(q.sql);
    expect(result.rows.length).toBeGreaterThan(1);
    if (q.chart_type !== "table") expect(result.columns).toEqual(expect.arrayContaining([q.chart_config.x_column, q.chart_config.y_column]));
    expect(/JOIN/.test(q.sql)).toBe(q.needsSecondTable);
  });
  it("answers what the explanations claim", () => {
    const [big, regions, clean, monthly] = TOUR_QUESTIONS.map((q) => run(q.sql).rows);
    expect(big.filter((r) => Number(r["Unit Price"]) >= 1000)).toHaveLength(2);
    expect(Number(big[2].revenue)).toBeLessThan(1000);
    expect(regions).toHaveLength(7);
    expect(clean).toHaveLength(4);
    expect(monthly).toHaveLength(12);
  });
});

it("tableNameFromFile", () => {
  expect(["My customers (1).csv", "data.csv", "2024.csv", "order.csv", "客户.csv"].map(tableNameFromFile)).toEqual([
    "my_customers_1", "table_data", "table_2024", "table_order", "table2",
  ]);
});
