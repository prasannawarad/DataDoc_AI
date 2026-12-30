/**
 * Works out what each column is for, from its name and values. Rules only, no AI.
 *
 * profileColumns() returns one entry per column:
 *   { column, type, role, reason, distinctCount, missingCount, missingPct, min, max, topValues }
 * role: primary_key | identifier | date | currency | measure | categorical | free_text | empty
 * min and max are set for dates and for numbers that measure something; topValues ([{ value, count }], up
 * to 5) for the rest.
 */
import { comparable, compareForSort, currencyOf, hasLeadingZero, isIdName, isMissing, isYearName, rowKey, toDate, toNumber } from "./values.js";

const MONEY_NAME = /(^|[_\s-])(price|cost|amount|revenue|sales|salary|income|profit|fee|tax|budget|spend|payment|usd|eur|gbp|inr)([_\s-]|$)/i;
const MAX_CATEGORIES = 50;

export function profileColumns(rows, columns, columnTypes, dateOrders = {}) {
  // Exact copies of a row shouldn't stop its ID from counting as unique.
  const seen = new Set();
  const uniqueRows = rows.filter((row) => {
    const key = rowKey(columns.map((c) => row[c]));
    return !seen.has(key) && seen.add(key);
  });
  return columns.map((column) => profileColumn(column, columnTypes[column], rows, uniqueRows, dateOrders[column]));
}

function profileColumn(column, type, rows, uniqueRows, dateOrder) {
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

  const isUnique = missingCount === 0 && uniqueRows.length > 1 && counts.size === uniqueRows.length;
  const role = findRole(stats, values, isUnique, rows.length, dateOrder);
  if (type === "date" || (type === "number" && ["measure", "currency"].includes(role.role))) return { ...stats, ...role };
  const topValues = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([value, count]) => ({ value, count }));
  return { ...stats, min: null, max: null, topValues, ...role };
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

function findRole({ column, type, distinctCount, min, max }, values, isUnique, rowCount, dateOrder) {
  const role = (name, reason) => ({ role: name, reason });
  const share = (test) => values.filter(test).length / values.length;
  const hasIdName = isIdName(column);

  if (!values.length) return role("empty", "Every value is missing.");
  if (type === "date") {
    const order = dateOrder?.isGuess
      ? ` The file could be day first or month first; it is read as ${dateOrder.order} first.`
      : dateOrder?.order === "day" ? " Written day first in the file." : "";
    return role("date", `Holds dates from ${min} to ${max}.${order}`);
  }

  const isWholeNumbers = type === "number" && values.every((v) => Number.isSafeInteger(toNumber(v)));
  const isRowNumber = isWholeNumbers && max - min === distinctCount - 1;
  const isCode = type === "string" && share((v) => !/\s/.test(v.trim()) && v.length <= 40) === 1;
  if (isUnique && ((hasIdName && type === "string") || (hasIdName && isWholeNumbers) || isRowNumber || isCode)) {
    const copies = distinctCount < rowCount ? ", apart from exact duplicate rows" : "";
    return role("primary_key", `Every row has its own value${copies}, so it can identify a row.`);
  }
  if (hasIdName) return role("identifier", "Named like a code, but values repeat or are missing. It may link to another table.");
  if (values.some(hasLeadingZero)) return role("identifier", "Codes with zeros in front, so they are kept as text.");

  if (type === "number") {
    if (isYearName(column) && isWholeNumbers) return role("categorical", "Years: useful for grouping, not for adding up.");
    const currencies = [...new Set(values.map(currencyOf).filter(Boolean))];
    if (currencies.length > 1) return role("currency", `Amounts in more than one currency (${currencies.join(", ")}). A total would mix them.`);
    if (currencies.length) return role("currency", `Amounts with a ${currencies[0]} sign.`);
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
