/** Works out each column's type and describes the table for the AI prompt. */
import { isMissing, toDate, toNumber } from "./values.js";
import { quoteIdent } from "./sqlParser.js";

const SAMPLE_ROWS = 50;
const ENOUGH = 0.7; // Share of cells that must fit, so a few bad values don't hide the real type.

/** Returns { column: "number" | "date" | "string" }. */
export function inferColumnTypes(rows, columns) {
  const types = {};
  columns.forEach((col) => {
    const samples = rows.slice(0, SAMPLE_ROWS).map((r) => r[col]).filter((v) => !isMissing(v));
    const share = (read) => samples.filter((v) => read(v) !== null).length / Math.max(samples.length, 1);
    if (share(toNumber) > ENOUGH) types[col] = "number";
    else if (share(toDate) > ENOUGH) types[col] = "date";
    else types[col] = "string";
  });
  return types;
}

/** Column names are written as SQL needs them, so ones with spaces appear in double quotes. */
export function generateSchemaDescription(columns, types, rows, tableName = "data") {
  const desc = columns.map((col) => {
    const values = rows.map((r) => r[col]).filter((v) => !isMissing(v));
    const samples = values.slice(0, 3).map((v) => String(v).slice(0, 60));
    return `  - ${quoteIdent(col)} (${types[col]}, ${new Set(values).size} unique values, e.g.: ${samples.join(", ")})`;
  }).join("\n");
  return `Table: "${tableName}" with ${rows.length} rows and ${columns.length} columns:\n${desc}`;
}
