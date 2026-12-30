/**
 * Works out what each column is for, from its name and values. Rules only, no AI.
 *
 * profileColumns() returns one entry per column:
 *   { column, type, role, reason, distinctCount, missingCount, missingPct, min, max, topValues }
 * role: primary_key | identifier | date | currency | measure | categorical | free_text | empty
 * min and max are set for numbers and dates; topValues ([{ value, count }], up to 5) for the rest.
 */
import { comparable, compareForSort, isMissing, rowKey, toDate, toNumber } from "./values.js";

const ID_NAME = /(^|[_\s-])(id|key|code|sku|uuid|guid)$|[a-z](Id|ID|Key|Code)$/;
const MONEY_NAME = /(^|[_\s-])(price|cost|amount|revenue|sales|salary|income|profit|fee|tax|budget|spend|payment|usd|eur|gbp|inr)([_\s-]|$)/i;
const MONEY_VALUE = /^\(?-?\s*[$€£₹]\s?\d[\d,]*(\.\d+)?\)?$/;
const MAX_CATEGORIES = 50;

export function profileColumns(rows, columns, columnTypes) {
  // Exact copies of a row shouldn't stop its ID from counting as unique.
  const seen = new Set();
  const uniqueRows = rows.filter((row) => {
    const key = rowKey(columns.map((c) => row[c]));
    return !seen.has(key) && seen.add(key);
  });
  return columns.map((column) => profileColumn(column, columnTypes[column], rows, uniqueRows));
}

function profileColumn(column, type, rows, uniqueRows) {
  const values = rows.map((r) => r[column]).filter((v) => !isMissing(v));
  const counts = new Map();
  values.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  const missingCount = rows.length - values.length;
  const stats = {
    column,
    type,
    distinctCount: counts.size,
    missingCount,
    missingPct: rows.length ? Number(((missingCount / rows.length) * 100).toFixed(1)) : 0,
    min: null,
    max: null,
    topValues: [],
  };
  if (type === "number" || type === "date") Object.assign(stats, range(values, type));
  else stats.topValues = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([value, count]) => ({ value, count }));

  const isUnique = missingCount === 0 && uniqueRows.length > 1 && counts.size === uniqueRows.length;
  return { ...stats, ...findRole(stats, values, isUnique, rows.length) };
}

function range(values, type) {
  const read = type === "number" ? toNumber : toDate;
  let min = null;
  let max = null;
  for (const v of values) {
    if (read(v) === null) continue;
    const key = comparable(v);
    if (!min || compareForSort(key, min.key) < 0) min = { key, v };
    if (!max || compareForSort(key, max.key) > 0) max = { key, v };
  }
  const show = (end) => end && (type === "number" ? toNumber(end.v) : end.v);
  return { min: show(min), max: show(max) };
}

function findRole({ column, type, distinctCount, min, max }, values, isUnique, rowCount) {
  const role = (name, reason) => ({ role: name, reason });
  const share = (test) => values.filter(test).length / values.length;
  const hasIdName = ID_NAME.test(column);

  if (!values.length) return role("empty", "Every value is missing.");
  if (type === "date") return role("date", `Holds dates from ${min} to ${max}.`);

  if (type === "string" && share((v) => MONEY_VALUE.test(v.trim())) > 0.7) {
    return role("currency", "Amounts with a currency sign. They are stored as text, so SUM and AVG skip them.");
  }

  const isWholeNumbers = type === "number" && values.every((v) => Number.isSafeInteger(toNumber(v)));
  const isRowNumber = isWholeNumbers && max - min === distinctCount - 1;
  const isCode = type === "string" && share((v) => !/\s/.test(v.trim()) && v.length <= 40) === 1;
  if (isUnique && ((hasIdName && type === "string") || (hasIdName && isWholeNumbers) || isRowNumber || isCode)) {
    const copies = distinctCount < rowCount ? ", apart from exact duplicate rows" : "";
    return role("primary_key", `Every row has its own value${copies}, so it can identify a row.`);
  }
  if (hasIdName) return role("identifier", "Named like an ID, but values repeat or are missing. It may link to another table.");

  if (type === "number") {
    return MONEY_NAME.test(column)
      ? role("currency", "Numbers in a column named like money.")
      : role("measure", "Numbers you can add up or average.");
  }
  if (distinctCount <= MAX_CATEGORIES && distinctCount <= values.length / 2) {
    return role("categorical", `Only ${distinctCount} different value${distinctCount === 1 ? "" : "s"}, so it works well for grouping.`);
  }
  if (isCode && distinctCount >= values.length * 0.8) return role("identifier", "Short codes that rarely repeat.");
  return role("free_text", "Mostly different text in each row, so grouping by it won't help.");
}
