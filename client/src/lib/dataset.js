/** CSV text -> everything the app knows about a table. The one place that runs the whole pipeline. */
import { parseCSV } from "./csvParser.js";
import { inferColumnTypes, generateSchemaDescription } from "./schemaInference.js";
import { runQualityChecks } from "./dataQuality.js";
import { profileColumns } from "./columnProfile.js";
import { isReserved } from "./sqlParser.js";

export function buildDataset(text, fileName, tableName = "data") {
  const { columns, rows } = parseCSV(text);
  const columnTypes = inferColumnTypes(rows, columns);
  return {
    name: tableName,
    fileName,
    rows,
    columns,
    columnTypes,
    schemaDesc: generateSchemaDescription(columns, columnTypes, rows, tableName),
    qualityReport: runQualityChecks(rows, columns, columnTypes),
    columnProfile: profileColumns(rows, columns, columnTypes),
  };
}

/** "My customers (1).csv" -> "my_customers_1": a table name that needs no quotes in SQL. */
export function tableNameFromFile(fileName) {
  const name = fileName.replace(/\.csv$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!name) return "table2";
  return name === "data" || isReserved(name) || /^(\d|true$|false$)/.test(name) ? `table_${name}` : name;
}
