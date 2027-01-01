import { describe, expect, it } from "vitest";
import { profileColumns } from "./columnProfile.js";
import { inferColumnTypes } from "./schemaInference.js";
import { buildDataset } from "./dataset.js";
import { getSampleCustomersCsv, getSampleOrdersCsv } from "./sampleData.js";

const roles = (profile) => Object.fromEntries(profile.map((p) => [p.column, p.role]));

function profile(columnValues) {
  const columns = Object.keys(columnValues);
  const length = Math.max(...Object.values(columnValues).map((v) => v.length));
  const rows = Array.from({ length }, (_, i) => Object.fromEntries(columns.map((c) => [c, columnValues[c][i] ?? ""])));
  return profileColumns(rows, columns, inferColumnTypes(rows, columns));
}

describe("profileColumns", () => {
  it("reads the sample orders", () => {
    const { columnProfile } = buildDataset(getSampleOrdersCsv(), "orders.csv");
    expect(roles(columnProfile)).toEqual({
      order_id: "primary_key", order_date: "date", customer_id: "identifier", region: "categorical", channel: "categorical",
      category: "categorical", product: "categorical", quantity: "measure", "Unit Price": "currency", revenue: "currency",
    });
    const by = Object.fromEntries(columnProfile.map((p) => [p.column, p]));
    expect(by.order_id.reason).toMatch(/except the repeated rows/);
    expect(by.channel).toMatchObject({ distinctCount: 2, missingCount: 12, missingPct: 5.9 });
    expect(by.channel.topValues[0].value).toBe("Online");
    expect(by.quantity).toMatchObject({ min: 1, max: 5, topValues: [] });
    expect(by.order_date.min).toBe("2024-01-01");
    expect(by.customer_id.reason).toBe("A code that repeats. It may link to another file.");
    expect(columnProfile.filter((p) => !p.reason).map((p) => p.column)).toEqual(["order_date"]); // Its range says it all.
  });
  it("reads the sample customers", () => {
    expect(roles(buildDataset(getSampleCustomersCsv(), "customers.csv").columnProfile)).toEqual({
      customer_id: "primary_key", customer_name: "free_text", segment: "categorical", city: "categorical",
    });
  });
  it("handles awkward columns", () => {
    expect(roles(profile({
      n: ["1", "2", "3", "4"],
      weight: ["1.5", "2.25", "9", "4"],
      paid: ["$1,200.50", "$3.00", "-$4", "$10"],
      comment: ["all good", "late box", "came broken", "ok then"],
      blank: ["", "null"],
      userId: ["7", "7", "8", "9"],
      valid: ["yes", "no", "yes", "no"],
    }))).toEqual({
      n: "primary_key", weight: "measure", paid: "currency", comment: "free_text", blank: "empty", userId: "identifier", valid: "categorical",
    });
  });
});
