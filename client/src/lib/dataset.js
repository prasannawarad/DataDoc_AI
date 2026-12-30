/** File bytes -> CSV text -> everything the app knows about a table. The one place that runs the whole pipeline. */
import { parseCSV } from "./csvParser.js";
import { inferColumnTypes } from "./schemaInference.js";
import { runQualityChecks } from "./dataQuality.js";
import { profileColumns } from "./columnProfile.js";
import { isReserved } from "./sqlParser.js";
import { findDateOrder, isMissing, toIsoDate } from "./values.js";

const DELIMITER_NAMES = { ";": "semicolons", "\t": "tabs", "|": "pipes (|)" };

/** Decodes a CSV file. Returns { text, notes }, or throws if the file isn't text. */
export function readCsvText(buffer) {
  const bytes = new Uint8Array(buffer);
  const isAt = (offset, ...expected) => expected.every((b, i) => bytes[offset + i] === b);
  if (isAt(0, 0x50, 0x4b, 3, 4)) throw new Error("this is an Excel or ZIP file with a .csv name. Export it as CSV first.");
  const start = bytes.subarray(0, 200);
  const zeros = (side) => start.filter((b, i) => i % 2 === side && b === 0).length / Math.max(start.length / 2, 1);

  let encoding = "utf-8";
  if (isAt(0, 0xff, 0xfe) || (zeros(1) > 0.7 && zeros(0) < 0.1)) encoding = "utf-16le";
  else if (isAt(0, 0xfe, 0xff) || (zeros(0) > 0.7 && zeros(1) < 0.1)) encoding = "utf-16be";
  else if (start.includes(0)) throw new Error("this file isn't text.");

  try {
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    return { text, notes: encoding === "utf-8" ? [] : ["The file uses UTF-16 text."] };
  } catch {
    // Older Excel files. Every byte is valid here, so accents could still be wrong for other languages.
    return {
      text: new TextDecoder("windows-1252").decode(bytes),
      notes: ["The file isn't UTF-8, so it was read as Windows (Latin) text. Check that accents look right."],
    };
  }
}

export function buildDataset(text, fileName, tableName = "data", readNotes = []) {
  const { columns, rows, delimiter, ...shape } = parseCSV(text);
  const notes = [...readNotes];
  if (delimiter !== ",") notes.push(`Cells are separated by ${DELIMITER_NAMES[delimiter] ?? `"${delimiter}"`}, not commas.`);
  if (delimiter !== ",") notes.push(...readDecimalCommas(rows, columns));
  const dateOrders = readDates(rows, columns, notes);

  const columnTypes = inferColumnTypes(rows, columns);
  const columnProfile = profileColumns(rows, columns, columnTypes, dateOrders);
  return {
    name: tableName,
    fileName,
    notes, // How the file was read, whenever that involved a choice.
    rows,
    columns,
    columnTypes,
    qualityReport: runQualityChecks(rows, columns, columnTypes, shape),
    columnProfile,
  };
}

const EU_NUMBER = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/;
const MUST_BE_DECIMAL = /,(\d{1,2}|\d{4,})$|\.\d{3},/; // "1,125" alone could be a thousand; "2,5" can't.

/** "1.234,50" -> "1234.50" in columns that clearly write decimals with a comma. */
function readDecimalCommas(rows, columns) {
  const changed = columns.filter((column) => {
    const values = rows.map((r) => r[column]).filter((v) => !isMissing(v));
    if (!values.some((v) => MUST_BE_DECIMAL.test(v)) || !values.every((v) => EU_NUMBER.test(v))) return false;
    for (const row of rows) row[column] = row[column].replace(/\./g, "").replace(",", ".");
    return true;
  });
  return changed.length ? [`${list(changed)}: numbers with a decimal comma (2,5) are shown with a point (2.5).`] : [];
}

/** SQL dates need one order, so day-first, dotted and dashed columns are rewritten as 2024-12-31. */
function readDates(rows, columns, notes) {
  const orders = {};
  for (const column of columns) {
    const found = findDateOrder(rows.map((r) => r[column]).filter((v) => !isMissing(v)));
    if (!found) continue;
    orders[column] = found;
    const isPlainUs = found.order === "month" && !rows.some((r) => /^\s*\d+[.-]/.test(r[column]));
    if (isPlainUs) {
      if (found.isGuess) notes.push(`${list([column])}: 03/04/2024 could be March or April. It is read as month first (March 4).`);
      continue;
    }
    for (const row of rows) row[column] = toIsoDate(row[column], found.order) ?? row[column];
    notes.push(`${list([column])}: dates are ${found.isGuess ? "assumed to be" : "written"} ${found.order} first, and shown as year-month-day.`);
  }
  return orders;
}

const list = (columns) => columns.map((c) => `"${c}"`).join(", ");

/** "My customers (1).csv" -> "my_customers_1": a table name that needs no quotes in SQL. */
export function tableNameFromFile(fileName) {
  const name = fileName.replace(/\.(csv|tsv|txt)$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!name) return "table2";
  return name === "data" || isReserved(name) || /^(\d|true$|false$)/.test(name) ? `table_${name}` : name;
}
