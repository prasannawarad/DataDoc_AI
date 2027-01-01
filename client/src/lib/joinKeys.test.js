import { describe, expect, it } from "vitest";
import { suggestJoinKeys } from "./joinKeys.js";
import { executeQuery } from "./sqlEngine.js";
import { buildDataset } from "./dataset.js";
import { getSampleCustomersCsv, getSampleOrdersCsv } from "./sampleData.js";

const table = (name, columns, cells) => ({ name, columns, rows: cells.map((c) => Object.fromEntries(columns.map((k, i) => [k, c[i]]))) });
const runJoin = (left, right, sql) => executeQuery(left.rows, left.columns, sql, { tables: { [right.name]: right } }).rows;

describe("suggestJoinKeys", () => {
  it("finds the sample key, with no fan-out warning", () => {
    const left = buildDataset(getSampleOrdersCsv(), "orders.csv");
    const right = buildDataset(getSampleCustomersCsv(), "customers.csv", "customers");
    const [best, ...rest] = suggestJoinKeys(left, right);
    expect(rest).toEqual([]);
    expect(best).toMatchObject({ leftColumn: "customer_id", rightColumn: "customer_id", matchedRows: 201, overlapPct: 98.5, joinedRows: 201, cardinality: "many-to-one", warning: null });
    expect(runJoin(left, right, best.sql)).toHaveLength(best.joinedRows);
  });
  it("warns when the key repeats, and predicts the row count", () => {
    const left = table("data", ["Order Ref", "customer id"], [["a", "x1"], ["b", "x1"], ["c", "x2"], ["d", ""]]);
    const right = table("visits", ["CustomerID", "day"], [["X1", "mon"], ["x1", "tue"], ["x2", "wed"], ["x9", ""]]);
    const [best] = suggestJoinKeys(left, right);
    expect(best).toMatchObject({ leftColumn: "customer id", rightColumn: "CustomerID", cardinality: "many-to-many", joinedRows: 5, overlapPct: 75 });
    expect(best.warning).toMatch(/repeats in both tables/);
    expect(runJoin(left, right, best.sql)).toHaveLength(5);
  });
  it("matches table name + id, and ranks it above chance number overlap", () => {
    const left = table("data", ["quantity", "product_id"], [["1", "3"], ["2", "2"], ["3", "1"]]);
    const right = table("products", ["id", "label"], [["1", "a"], ["2", "b"], ["3", "c"]]);
    expect(suggestJoinKeys(left, right).map((s) => s.leftColumn)).toEqual(["product_id"]);
  });
  it("finds text keys whose names differ", () => {
    const left = table("data", ["sku"], [["AB"], ["CD"], ["EF"]]);
    const right = table("stock", ["item"], [["ab"], ["cd"], ["ef"]]);
    expect(suggestJoinKeys(left, right)[0]).toMatchObject({ leftColumn: "sku", rightColumn: "item", cardinality: "one-to-one" });
  });
  it("suggests nothing when no values match", () => {
    expect(suggestJoinKeys(table("data", ["id"], [["1"]]), table("t", ["id"], [["2"]]))).toEqual([]);
  });
});
