/** Works out each column's type. */
import { hasLeadingZero, isIdName, isMissing, MOST, toDate, toNumber } from "./values.js";

const SAMPLE_VALUES = 1000;

/** Returns { column: "number" | "date" | "string" }. */
export function inferColumnTypes(rows, columns) {
  const types = {};
  columns.forEach((col) => {
    const samples = [];
    for (const row of rows) {
      if (!isMissing(row[col]) && samples.push(row[col]) === SAMPLE_VALUES) break;
    }
    const share = (read) => samples.filter((v) => read(v) !== null).length / Math.max(samples.length, 1);
    if (holdsCodes(rows, col)) types[col] = "string";
    else if (share(toNumber) > MOST) types[col] = "number";
    else if (share(toDate) > MOST) types[col] = "date";
    else types[col] = "string";
  });
  return types;
}

/**
 * "02139" is a code: as a number it would lose its zero. One "0100" in a column of amounts is only a slip,
 * so the name must say ID, or most values must start with 0 or have the same number of digits as that one.
 */
function holdsCodes(rows, column) {
  const values = rows.map((r) => r[column]).filter((v) => !isMissing(v));
  const first = values.find(hasLeadingZero);
  if (first === undefined) return false;
  const looksLikeCode = (v) => hasLeadingZero(v) || (/^\d+$/.test(v.trim()) && v.trim().length === first.trim().length);
  return isIdName(column) || values.filter(looksLikeCode).length > values.length * MOST;
}
