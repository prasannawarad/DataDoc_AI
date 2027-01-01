/** What a column's values look like, for the small drawings on the Data page. Pure functions. */
import { isMissing, toDate, toNumber } from "./values.js";

const BINS = 16;
const MAX_NAMES = 4;

/**
 * Counts numbers or dates in equal steps from the lowest to the highest.
 * limits: { low, high } of the column's outlier issue, if it has one.
 * @returns {Array<{ count, isOdd }> | null} isOdd: everything in this step is far from the rest. Null for one repeated value
 */
export function histogram(cells, type, limits) {
  const read = type === "date" ? toDate : toNumber;
  const values = cells.map(read).filter((v) => v !== null);
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  if (!(min < max)) return null;
  // Whole numbers such as 1 to 5 get a step each, or the steps between them would look like gaps in the data.
  const isWhole = type === "number" && max - min < BINS && values.every(Number.isInteger);
  const steps = isWhole ? max - min + 1 : BINS;
  const scale = Number.isFinite(max - min) ? 1 : 0.25; // The range itself can be too large for a number.
  const width = isWhole ? 1 : (max * scale - min * scale) / BINS;
  const bins = Array.from({ length: steps }, () => ({ count: 0, odd: 0 }));
  for (const v of values) {
    const bin = bins[Math.min(steps - 1, Math.floor((v * scale - min * scale) / width))];
    bin.count++;
    if (limits && (v < limits.low || v > limits.high)) bin.odd++;
  }
  return bins.map(({ count, odd }) => ({ count, isOdd: count > 0 && odd === count }));
}

/** The most common values and, on one line, all the others: { names: [{ value, count }], others: { values, count } | null } */
export function topNames({ topValues, distinctCount, missingCount }, rowCount) {
  const names = topValues.slice(0, distinctCount === MAX_NAMES + 1 ? MAX_NAMES + 1 : MAX_NAMES); // "1 other" would take the same line.
  const shown = names.reduce((sum, n) => sum + n.count, 0);
  const values = distinctCount - names.length;
  return { names, others: values > 0 ? { values, count: rowCount - missingCount - shown } : null };
}

/** The mean of the cells that are numbers. */
export function average(cells) {
  const values = cells.filter((v) => !isMissing(v)).map(toNumber).filter((v) => v !== null);
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** 0 -> A, 25 -> Z, 26 -> AA, as in a spreadsheet. */
export function columnLetter(index) {
  const last = String.fromCharCode(65 + (index % 26));
  return index < 26 ? last : columnLetter(Math.floor(index / 26) - 1) + last;
}
