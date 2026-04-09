/**
 * Schema inference — extracted verbatim from DataDocAI monolith.
 */

export function inferColumnTypes(rows, columns) {
  const types = {};
  columns.forEach(col => {
    const samples = rows.slice(0, 50).map(r => r[col]).filter(v => v != null && v !== "");
    const numCount = samples.filter(v => !isNaN(Number(v))).length;
    const dateCount = samples.filter(v => !isNaN(Date.parse(v)) && typeof v === "string" && v.length > 4).length;
    if (numCount / Math.max(samples.length, 1) > 0.7) types[col] = "number";
    else if (dateCount / Math.max(samples.length, 1) > 0.7) types[col] = "date";
    else types[col] = "string";
  });
  return types;
}

export function generateSchemaDescription(columns, types, rows) {
  const desc = columns.map(col => {
    const t = types[col];
    const samples = rows.slice(0, 5).map(r => r[col]).filter(Boolean);
    const uniqueCount = new Set(rows.map(r => r[col])).size;
    return `  - ${col} (${t}, ${uniqueCount} unique values, e.g.: ${samples.slice(0, 3).join(", ")})`;
  }).join("\n");
  return `Table: "data" with ${rows.length} rows and ${columns.length} columns:\n${desc}`;
}
