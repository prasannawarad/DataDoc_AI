import { expect, it } from "vitest";
import { showValue } from "./values.js";

it("makes spaces at the ends of a value visible", () => {
  expect([" a b ", "West", 3].map(showValue)).toEqual(["␣a b␣", "West", "3"]);
});
import { formatNumber, isIdName, toNumber } from "./values.js";

it("reads thousands separators and currency signs, but not lookalikes", () => {
  const numbers = { "1,100": 1100, "1,234,567.5": 1234567.5, "$1,200.50": 1200.5, "-$4": -4, "$-4": -4, "($1,000)": -1000, "€ 20": 20, "₹1,00,000": 100000, "+5": 5, "1e3": 1000, "007": 7 };
  for (const [text, n] of Object.entries(numbers)) expect(toNumber(text), text).toBe(n);
  for (const text of ["1,10", "11,00", "1,,100", "1,1000", "555-0110", "$", "$1,20", "(5)", "1,2,3", "12%", ",100"]) expect(toNumber(text), text).toBeNull();
});

it("shows numbers without losing or inventing meaning", () => {
  expect(formatNumber(1234567.891)).toBe("1,234,567.891");
  expect(formatNumber(2024, "Year")).toBe("2024");
  expect(formatNumber(10045, "customer_id")).toBe("10045");
  expect(formatNumber(0.00001234)).toBe("0.00001234");
  expect(formatNumber(0.1 + 0.2)).toBe("0.3");
  expect(formatNumber(204.494318181818)).toBe("204.4943");
  expect(formatNumber(1e-12)).toBe("1e-12");
});

it("knows ID names in any case", () => {
  for (const name of ["ID", "Customer ID", "customerId", "SKU", "Postal Code", "ZIP", "zip_code", "order_id", "Phone"]) expect(isIdName(name), name).toBe(true);
  for (const name of ["paid", "valid", "Amount", "Width", "grid", "encoded"]) expect(isIdName(name), name).toBe(false);
});
