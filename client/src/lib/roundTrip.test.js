/** Opens hundreds of generated files and compares every cell with the original: unchanged, or changed without loss and noted. */
import { expect, it } from "vitest";
import { buildDataset } from "./dataset.js";

let seed = 7;
const upTo = (n) => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * n);
};
const pick = (list) => list[upTo(list.length)];
const two = (n) => String(n).padStart(2, "0");
const day = () => 1 + upTo(28);
const month = () => 1 + upTo(12);

// Column contents by kind. The kinds under NEVER must come through untouched, whatever is in the other columns.
const NEVER = {
  version: () => `${1 + upTo(9)}.${1 + upTo(12)}.${10 + upTo(20)}`,
  part: () => `${1 + upTo(28)}-${1 + upTo(12)}-${10 + upTo(80)}`,
  zip: () => pick(["02139", "90036", "10001", "00501"]),
  bothOrders: (i) => (i < 2 ? ["13/02/2024", "02/13/2024"][i] : `${two(day())}/${two(month())}/2024`),
  usDate: (i) => `${month()}/${i ? day() : 25}/2024`,
  iso: () => `2024-${two(month())}-${two(day())}`,
  text: () => pick(["Smith, John", "a;b", "x|y", ' "hi" ', "1,2,3", "N/A", "", "null", "5 kg", "1,1000", " padded "]),
  money: () => `$${upTo(900)}.${two(upTo(100))}`,
};
const MAYBE = {
  thousands: () => pick([`${1 + upTo(99)},${100 + upTo(900)}`, String(upTo(1000))]),
  thousandsAndCents: () => pick(["", "$", "-"]) + `${1 + upTo(999)},${100 + upTo(900)}.${two(upTo(100))}`,
  decimalComma: () => pick(["", "-"]) + `${upTo(2000)},${1 + upTo(9)}`,
  bothMarks: () => `${1 + upTo(99)}.${100 + upTo(900)},${two(upTo(100))}`,
  dotThousands: () => `${1 + upTo(9)}.${100 + upTo(900)}`,
  codeList: () => `${100 + upTo(900)},${100 + upTo(900)}`,
  dayFirst: (i) => `${i ? day() : 25}/${two(month())}/2024${pick(["", " 14:30"])}`,
  dotted: () => `${two(day())}.${two(month())}.2024`,
};
const KINDS = { ...NEVER, ...MAYBE };

const quote = (cell, delimiter) => (/["\n]|^\s|\s$/.test(cell) || cell.includes(delimiter) ? `"${cell.replace(/"/g, '""')}"` : cell);
const digits = (s) => s.replace(/\D/g, "");

/** Lossless: a date keeps its day, month, year and time; a number keeps its digits, sign, currency and size. */
function isLossless(before, after) {
  const date = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/.exec(before);
  if (date) return [`${date[3]}-${two(date[2])}-${two(date[1])}`, `${date[3]}-${two(date[1])}-${two(date[2])}`].some((iso) => after === iso + date[4]);
  return digits(before) === digits(after) && before.replace(/[\d.,]/g, "") === after.replace(/[\d.]/g, "");
}

it("every cell is unchanged, or converted without loss and noted", () => {
  let converted = 0;
  for (let file = 0; file < 600; file++) {
    const kinds = Array.from({ length: 2 + upTo(5) }, () => pick(Object.keys(KINDS)));
    const names = kinds.map((kind, i) => `${kind}${i}`);
    const grid = Array.from({ length: 3 + upTo(20) }, (_, row) => [...kinds.map((kind) => KINDS[kind](row)), `row${row}`]);
    const delimiter = pick([",", ";", "\t", "|"]);
    const text = [[...names, "last"], ...grid].map((row) => row.map((c) => quote(c, delimiter)).join(delimiter)).join("\n");

    const d = buildDataset(text, "f.csv");
    expect(d.columns, text).toEqual([...names, "last"]);
    expect(d.rows).toHaveLength(grid.length);
    names.forEach((name, c) => {
      const changed = grid.map((row, r) => [row[c], d.rows[r][name]]).filter(([before, after]) => before !== after);
      if (!changed.length) return;
      converted += changed.length;
      expect(Object.keys(NEVER), `${name}: ${changed[0]}`).not.toContain(kinds[c]);
      for (const [before, after] of changed) expect(isLossless(before, after), `${before} -> ${after}`).toBe(true);
      expect(d.notes.filter((n) => n.startsWith(`"${name}": `) && !/kept as text/.test(n)), name).toHaveLength(1);
      // All or nothing: a half-converted column would mix two meanings.
      expect(d.rows.filter((r) => /[,/]/.test(r[name])), name).toHaveLength(0);
    });
  }
  expect(converted).toBeGreaterThan(1000);
});
