/** File bytes -> CSV text -> everything the app knows about a table. The one place that runs the whole pipeline. */
import { parseCSV } from "./csvParser.js";
import { inferColumnTypes } from "./schemaInference.js";
import { runQualityChecks } from "./dataQuality.js";
import { profileColumns } from "./columnProfile.js";
import { isReserved } from "./sqlParser.js";
import { readNumberStyles } from "./numberStyle.js";
import { findDateOrder, isMissing, toIsoDate } from "./values.js";

export const DELIMITER_NAMES = { ",": "commas", ";": "semicolons", "\t": "tabs", "|": "pipes (|)" };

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

/** options.delimiter overrules the one the parser would choose. */
export function buildDataset(text, fileName, tableName = "data", readNotes = [], options = {}) {
  const { columns, rows, rowLines, delimiter, alsoFits, ...shape } = parseCSV(text, options.delimiter);
  const nameOf = (mark) => DELIMITER_NAMES[mark] ?? `"${mark}"`;
  const notes = [...readNotes];
  if (delimiter !== ",") notes.push(`Cells are separated by ${nameOf(delimiter)}, not commas.`);
  if (alsoFits.length) notes.push(`Splitting on ${alsoFits.map(nameOf).join(" or ")} would fit too. If the columns look wrong, change "Split by".`);
  readNumberStyles(rows, columns, delimiter, notes);
  const { dateOrders, mixedDates } = readDates(rows, columns, notes);

  const columnTypes = inferColumnTypes(rows, columns);
  for (const { column } of mixedDates) columnTypes[column] = "string"; // Half of its dates would be read wrongly.
  const columnProfile = profileColumns(rows, columns, columnTypes, dateOrders).map((profile, j) => ({
    ...profile,
    // How many of its blanks are in rows that stop before this column. A column of extra cells is blank in nearly every row.
    endedEarlyCount: shape.extraColumns.includes(profile.column) ? 0 : shape.shortWidths.filter((width) => width <= j).length,
  }));
  return {
    name: tableName,
    fileName,
    delimiter,
    notes, // How the file was read, whenever that involved a choice.
    rows,
    rowLines, // The line of the file each row starts on.
    columns,
    columnTypes,
    qualityReport: runQualityChecks(rows, columns, columnTypes, { ...shape, rowLines, mixedDates }),
    columnProfile,
  };
}

/**
 * SQL dates need one order, so day-first, dotted and dashed columns are rewritten as 2024-12-31. Only when
 * the column proves its order: a guess is noted, and the cells stay as they are.
 */
function readDates(rows, columns, notes) {
  const dateOrders = {};
  const mixedDates = [];
  for (const column of columns) {
    const found = findDateOrder(rows.map((r) => r[column]).filter((v) => !isMissing(v)), column);
    if (!found) continue;
    if (found.conflict) mixedDates.push({ column, ...found });
    if (found.unclear) notes.push(`"${column}": ${found.unclear} could be ${found.couldBe}, so it is kept as text.`);
    if (!found.order) continue;
    dateOrders[column] = found;
    if (found.isGuess) {
      notes.push(`"${column}": 03/04/2024 could be March or April. It is read as month first (March 4).`);
      continue;
    }
    if (found.order === "month" && !rows.some((r) => /^\s*\d+[.-]/.test(r[column]))) continue; // Already readable.
    for (const row of rows) row[column] = toIsoDate(row[column], found.order) ?? row[column];
    notes.push(`"${column}": dates are written ${found.order} first, and shown as year-month-day.`);
  }
  return { dateOrders, mixedDates };
}

/** "My customers (1).csv" -> "my_customers_1": a table name that needs no quotes in SQL. */
export function tableNameFromFile(fileName) {
  const name = fileName.replace(/\.(csv|tsv|txt)$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!name) return "table2";
  return name === "data" || isReserved(name) || /^(\d|true$|false$)/.test(name) ? `table_${name}` : name;
}
