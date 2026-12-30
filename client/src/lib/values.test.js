import { expect, it } from "vitest";
import { showValue } from "./values.js";

it("makes spaces at the ends of a value visible", () => {
  expect([" a b ", "West", 3].map(showValue)).toEqual(["␣a b␣", "West", "3"]);
});
