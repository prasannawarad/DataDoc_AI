import { expect, it } from "vitest";
import { INK_TYPES, inkPaths } from "./ink.js";

it("draws the same shape for the same seed, and another for another", () => {
  for (const type of INK_TYPES) expect(inkPaths(type, 80, 20, 4)).toEqual(inkPaths(type, 80, 20, 4));
  expect(inkPaths("circle", 80, 20, 4)).not.toEqual(inkPaths("circle", 80, 20, 5));
});

it("gives valid path data for any size", () => {
  for (const type of INK_TYPES) {
    for (const [w, h] of [[0, 0], [1, 1], [4000, 36]]) {
      const paths = inkPaths(type, w, h, 0);
      expect(paths.length).toBeGreaterThan(0);
      for (const d of paths) expect(d).toMatch(/^M-?[\d.]+ -?[\d.]+([CL -]|[\d.])+$/);
    }
  }
});
