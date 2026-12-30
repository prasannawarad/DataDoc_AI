/**
 * Suggests which columns link two tables, scored on how alike the names are and how many
 * left-table rows find a match. Values are compared exactly as the SQL engine's "=" does.
 */
import { equalityKey } from "./values.js";
import { quoteIdent } from "./sqlParser.js";

const MIN_SCORE = 0.45;
const MAX_SUGGESTIONS = 5;

/**
 * @param left, right  { name, rows, columns }
 * @returns best first: { leftColumn, rightColumn, score (0-1), overlapPct (left rows with a match),
 *   nameSimilarity (0-1), leftUnique, rightUnique, cardinality, joinedRows, warning (or null), sql }
 */
export function suggestJoinKeys(left, right) {
  const leftColumns = left.columns.map((c) => countValues(left.rows, c));
  const rightColumns = right.columns.map((c) => countValues(right.rows, c));
  const suggestions = [];
  for (const l of leftColumns) {
    for (const r of rightColumns) {
      const suggestion = comparePair(l, r, left, right);
      if (suggestion && suggestion.score >= MIN_SCORE) suggestions.push(suggestion);
    }
  }
  return suggestions.sort((a, b) => b.score - a.score || b.overlapPct - a.overlapPct).slice(0, MAX_SUGGESTIONS);
}

function countValues(rows, column) {
  const counts = new Map();
  for (const row of rows) {
    const key = equalityKey(row[column]);
    if (key !== null) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const keys = [...counts.keys()];
  return {
    column,
    counts,
    isUnique: keys.every((k) => counts.get(k) === 1),
    isMostlyNumbers: keys.filter((k) => k.startsWith("0:")).length > keys.length / 2,
  };
}

function comparePair(l, r, left, right) {
  let matchedRows = 0;
  let joinedRows = 0;
  for (const [key, count] of l.counts) {
    const matches = r.counts.get(key) || 0;
    if (matches) matchedRows += count;
    joinedRows += count * matches;
  }
  if (!matchedRows) return null;

  const overlap = matchedRows / left.rows.length;
  const nameSimilarity = compareNames(l.column, r.column, left.name, right.name);
  // Small numbers match by chance (a quantity of 3 and customer 3), so for numbers the name counts more.
  const nameWeight = l.isMostlyNumbers ? 0.6 : 0.5;
  // A real key is almost always unique in at least one table.
  const keyFactor = l.isUnique || r.isUnique ? 1 : 0.8;
  const score = (nameWeight * nameSimilarity + (1 - nameWeight) * overlap) * keyFactor;

  const side = (column, table) => `${quoteIdent(table.name)}.${quoteIdent(column)}`;
  return {
    leftColumn: l.column,
    rightColumn: r.column,
    score: Number(score.toFixed(2)),
    overlapPct: Number((overlap * 100).toFixed(1)),
    nameSimilarity: Number(nameSimilarity.toFixed(2)),
    leftUnique: l.isUnique,
    rightUnique: r.isUnique,
    cardinality: `${l.isUnique ? "one" : "many"}-to-${r.isUnique ? "one" : "many"}`,
    joinedRows,
    warning: fanOutWarning(l, r, left, right, joinedRows),
    sql: `SELECT * FROM ${quoteIdent(left.name)} INNER JOIN ${quoteIdent(right.name)} ON ${side(l.column, left)} = ${side(r.column, right)}`,
  };
}

/** Only a repeat on the right multiplies left rows; many orders for one customer is normal. */
function fanOutWarning(l, r, left, right, joinedRows) {
  if (r.isUnique) return null;
  const where = l.isUnique ? `"${r.column}" repeats in ${right.name}` : "This key repeats in both tables";
  return `${where}, so one ${left.name} row can appear several times (${joinedRows.toLocaleString("en-US")} rows after the join). Totals may be too high.`;
}

const words = (name) => name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const GENERIC = new Set(["id", "key", "code", "no", "number", "name"]);

function compareNames(leftColumn, rightColumn, leftTable, rightTable) {
  const a = words(leftColumn);
  const b = words(rightColumn);
  if (a.join("") === b.join("")) return 1;
  // "customer_id" and plain "id" in a table called customers.
  const withTable = (column, table) => [...words(table).map((w) => w.replace(/s$/, "")), ...column].join("");
  if (withTable(b, rightTable) === a.join("") || withTable(a, leftTable) === b.join("")) return 0.9;

  // Otherwise the share of words in common. Sharing only "id" means nothing.
  const shared = a.filter((w) => b.some((v) => v === w || (Math.min(v.length, w.length) >= 4 && (v.startsWith(w) || w.startsWith(v)))));
  if (!shared.some((w) => !GENERIC.has(w))) return 0;
  return Math.min(1, shared.length / (a.length + b.length - shared.length));
}
