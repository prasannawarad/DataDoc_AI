/** Works out each column's type. */
import { hasLeadingZero, isMissing, toDate, toNumber } from "./values.js";

const SAMPLE_VALUES = 1000;
const ENOUGH = 0.7; // Share of cells that must fit, so a few bad values don't hide the real type.

/** Returns { column: "number" | "date" | "string" }. */
export function inferColumnTypes(rows, columns) {
  const types = {};
  columns.forEach((col) => {
    const samples = [];
    for (const row of rows) {
      if (!isMissing(row[col]) && samples.push(row[col]) === SAMPLE_VALUES) break;
    }
    const share = (read) => samples.filter((v) => read(v) !== null).length / Math.max(samples.length, 1);
    // "02139" is a code: as a number it would lose its zero.
    if (rows.some((r) => hasLeadingZero(r[col]))) types[col] = "string";
    else if (share(toNumber) > ENOUGH) types[col] = "number";
    else if (share(toDate) > ENOUGH) types[col] = "date";
    else types[col] = "string";
  });
  return types;
}
