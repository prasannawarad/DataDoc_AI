/**
 * dataQuality.js — DataDoc AI Data Quality Engine
 * Detects: missing values, duplicates, type mismatches,
 * numeric outliers (z-score), high-cardinality, inconsistent categories, rows that don't fit the header, mixed date orders and stray leading zeros.
 *
 * Each issue carries two queries that run in sqlEngine.js:
 *   viewQuery shows the problem; fixQuery returns the data without it (or, where no
 *   automatic fix is safe, the summary you need to decide).
 *
 * Where a check counts cells, locateIssue() finds the same cells with the same rule, for the marks on screen.
 *
 * Usage: import { runQualityChecks } from '../lib/dataQuality';
 *        const report = runQualityChecks(data, columns, columnTypes);
 */
import { hasLeadingZero, isIdName, isMissing, isSplitDate, isYearName, rowKey, toNumber } from "./values.js";
import { quoteIdent } from "./sqlParser.js";

const MAX_QUOTE = 80; // A description goes into the report and, if asked for, to the AI.
const cutQuote = (v) => (v.length > MAX_QUOTE ? `${v.slice(0, MAX_QUOTE)}…` : v);
const percent = (count, total) => parseFloat(((count / total) * 100).toFixed(1));

/** What each problem takes off the score of 100. "info" is good to know, and not a problem. */
export const SEVERITY_POINTS = { high: 15, medium: 7, low: 3, info: 0 };

/** Within one severity: first what bends the results most, or is easiest to see. Blanks are the most common, and the dullest. */
const KIND_ORDER = [
  'extra_cells', 'outlier', 'inconsistent_categories', 'duplicates', 'mixed_date_order', 'type_mismatch', 'leading_zero', 'short_rows', 'missing',
  'high_cardinality',
];

// The rules shared by the checks below and locateIssue(), so what is counted and what is marked can't differ.
const isNotNumber = (v) => !isMissing(v) && toNumber(v) === null;
const isOutside = (n, { low, high }) => n !== null && (n < low || n > high);

/** Rows that repeat an earlier row: Map(index of the repeat -> index of the first copy). */
export function repeatedRows(data, columns) {
  const firsts = new Map();
  const repeats = new Map();
  data.forEach((row, i) => {
    const key = rowKey(columns.map(c => row[c]));
    if (firsts.has(key)) repeats.set(i, firsts.get(key));
    else firsts.set(key, i);
  });
  return repeats;
}

/**
 * The cells an issue from runQualityChecks() is about: { rows: [row index, ...], columns: [name, ...] }.
 * columns is null when the whole row is meant (duplicates). There are as many rows as the issue counted, except
 * - inconsistent_categories, which is about the column: these are the rows that don't use its usual spelling
 * - high_cardinality, which has no cell to point at.
 * `data` may be just the first rows of the table, to mark only what is on screen.
 */
export function locateIssue({ issue, column, rule }, data, columns, rowLines) {
  const rowsWhere = (test) => data.flatMap((row, i) => (test(row, i) ? [i] : []));
  const cells = (test) => ({ rows: rowsWhere((row) => test(row[column])), columns: [column] });
  const onLines = () => {
    const lines = new Set(rule.lines);
    return { rows: rowsWhere((_, i) => lines.has(rowLines[i])), columns: rule.columns };
  };
  switch (issue) {
    case 'missing': {
      const endedEarly = new Set(rule?.endedEarly);
      return { rows: rowsWhere((row, i) => isMissing(row[column]) && !endedEarly.has(rowLines[i])), columns: [column] };
    }
    case 'type_mismatch': return cells(isNotNumber);
    case 'leading_zero': return cells(hasLeadingZero);
    case 'mixed_date_order': return cells(isSplitDate);
    case 'outlier': return cells(v => isOutside(toNumber(v), rule));
    case 'inconsistent_categories': {
      const unusual = new Set(rule.unusual);
      return cells(v => unusual.has(v));
    }
    case 'duplicates': return { rows: [...repeatedRows(data, columns).keys()], columns: null };
    case 'extra_cells':
    case 'short_rows': return onLines();
    default: return { rows: [], columns: [] };
  }
}

/** Issues parseCSV() found in the file itself. There is no safe automatic fix: only the owner knows which cell moved. */
export function detectRowShape({ longLines = [], shortLines = [], extraColumns = [] }, data, columns) {
  const issue = (type, lines, severity, text, viewQuery, note, columns) => {
    if (!lines.length) return null;
    const shown = lines.slice(0, 10).join(', ') + (lines.length > 10 ? ', ...' : '');
    const [rows, have] = lines.length === 1 ? ['row', 'has'] : ['rows', 'have'];
    const label = `${lines.length} ${rows} ${have} ${text} than the header (line${lines.length === 1 ? '' : 's'} ${shown})`;
    return { type, rowCount: lines.length, pct: percent(lines.length, data.length), severity, label, viewQuery, note, rule: { lines, columns } };
  };
  const last = columns.filter(c => !extraColumns.includes(c)).at(-1);
  return [
    issue('extra_cells', longLines, 'high', 'more cells',
      `SELECT * FROM data WHERE ${extraColumns.map(c => `${quoteIdent(c)} IS NOT NULL`).join(' OR ')}`,
      'Often a value with a separator in it that should be in quotes. The extra cells are kept in new columns', extraColumns),
    issue('short_rows', shortLines, percent(shortLines.length, data.length) >= 5 ? 'medium' : 'low', 'fewer cells',
      `SELECT * FROM data WHERE ${quoteIdent(last)} IS NULL`,
      'The cells missing at the end are left blank', [last])
  ].filter(Boolean);
}

/** Columns findDateOrder() found both orders in. Only the owner can say which is meant, so nothing is converted. */
export function detectMixedDates(mixedDates, total) {
  return mixedDates.map(({ column, conflict, count }) => {
    const name = quoteIdent(column);
    return {
      type: 'mixed_date_order',
      column,
      rowCount: count,
      pct: percent(count, total),
      severity: 'high',
      label: `"${column}" mixes day-first and month-first dates (${conflict.map(cutQuote).join(' and ')})`,
      viewQuery: `SELECT ${name}, COUNT(*) AS row_count FROM data GROUP BY ${name} ORDER BY COUNT(*) DESC`,
      note: 'Left as written and treated as text, because 03/04/2024 could be either',
      rule: { example: conflict }
    };
  });
}

/** A zero in front in a number column. In a column of codes it would be right, and the column would be text. */
export function detectLeadingZeros(data, columnTypes) {
  return Object.keys(columnTypes).filter(c => columnTypes[c] === 'number').map(col => {
    const found = data.map(r => r[col]).filter(hasLeadingZero);
    if (!found.length) return null;
    const name = quoteIdent(col);
    return {
      type: 'leading_zero',
      column: col,
      rowCount: found.length,
      pct: percent(found.length, data.length),
      severity: 'low',
      label: `${found.length} number${found.length === 1 ? '' : 's'} in "${col}" with a zero in front (e.g. "${cutQuote(found[0].trim())}")`,
      viewQuery: `SELECT * FROM data WHERE TYPEOF(${name}) = 'number' AND TRIM(${name}) LIKE '0_%' AND ${name} NOT LIKE '%.%' AND ${name} NOT LIKE '%e%'`,
      note: 'It may be a typo, or a code among the numbers'
    };
  }).filter(Boolean);
}

/**
 * Blank cells per column. A row that ended early has its own issue, so the cells it never had don't count again:
 * endsAt is a Map(row index -> how many cells it has). Their lines go into the rule, for locateIssue().
 */
export function detectMissing(data, columns, { endsAt = new Map(), rowLines = [] } = {}) {
  const total = data.length;
  if (!total) return [];

  return columns
    .map((col, j) => {
      const endedEarly = [...endsAt].filter(([, cells]) => cells <= j).map(([i]) => rowLines[i]);
      const missingCount = data.filter(row => isMissing(row[col])).length - endedEarly.length;
      if (missingCount === 0) return null;

      const pct = percent(missingCount, total);
      const name = quoteIdent(col);
      return {
        type: 'missing',
        column: col,
        missingCount,
        pct,
        severity: pct >= 20 ? 'high' : pct >= 5 ? 'medium' : 'low',
        label: `${pct}% missing in "${col}"`,
        fixQuery: `SELECT * FROM data WHERE ${name} IS NOT NULL`,
        viewQuery: `SELECT * FROM data WHERE ${name} IS NULL`,
        ...(endedEarly.length && { rule: { endedEarly } })
      };
    })
    .filter(Boolean);
}

export function detectDuplicates(data, columns) {
  if (!data.length) return null;
  const dupCount = repeatedRows(data, columns).size;
  if (!dupCount) return null;
  const pct = percent(dupCount, data.length);
  const names = columns.map(quoteIdent).join(', ');
  return {
    type: 'duplicates',
    duplicateCount: dupCount,
    pct,
    severity: pct >= 10 ? 'high' : pct >= 2 ? 'medium' : 'low',
    label: `${dupCount} duplicate row${dupCount === 1 ? '' : 's'} (${pct}%)`,
    fixQuery: `SELECT DISTINCT * FROM data`,
    viewQuery: `SELECT ${names}, COUNT(*) AS occurrences FROM data GROUP BY ${names} HAVING COUNT(*) > 1 ORDER BY COUNT(*) DESC`
  };
}

export function detectTypeIssues(data, columnTypes) {
  if (!data.length || !columnTypes) return [];
  return Object.entries(columnTypes)
    .filter(([, t]) => t === 'number')
    .map(([col]) => {
      const bad = data.map(r => r[col]).filter(isNotNumber);
      if (!bad.length) return null;
      const pct = percent(bad.length, data.length);
      const examples = [...new Set(bad)].slice(0, 3).map(cutQuote).join('", "');
      const name = quoteIdent(col);
      return {
        type: 'type_mismatch',
        column: col,
        badValueCount: bad.length,
        pct,
        severity: pct >= 10 ? 'high' : pct >= 2 ? 'medium' : 'low',
        label: `Type mismatch in "${col}" — ${bad.length} non-numeric values (e.g. "${examples}")`,
        fixQuery: `SELECT * FROM data WHERE TYPEOF(${name}) <> 'text'`,
        viewQuery: `SELECT ${name}, COUNT(*) AS row_count FROM data WHERE TYPEOF(${name}) = 'text' GROUP BY ${name} ORDER BY COUNT(*) DESC`
      };
    })
    .filter(Boolean);
}

export function detectOutliers(data, numericColumns) {
  if (!data.length || !numericColumns.length) return [];
  return numericColumns
    .map(col => {
      const vals = data.map(r => toNumber(r[col])).filter(v => v !== null);
      if (vals.length < 10) return null;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const std = Math.sqrt(vals.map(v => (v - mean) ** 2).reduce((a, b) => a + b, 0) / vals.length);
      if (std === 0) return null;
      // Count with the same rounded limits the SQL uses, so the two always agree.
      const [low, high] = [mean - 3 * std, mean + 3 * std].map(v => Number(v.toPrecision(8)));
      const outliers = vals.filter(v => isOutside(v, { low, high }));
      if (!outliers.length) return null;
      const pct = percent(outliers.length, vals.length);
      const name = quoteIdent(col);
      return {
        type: 'outlier',
        column: col,
        outlierCount: outliers.length,
        pct,
        mean: parseFloat(mean.toFixed(2)),
        std: parseFloat(std.toFixed(2)),
        severity: pct >= 5 ? 'high' : pct >= 1 ? 'medium' : 'low',
        label: `${outliers.length} outliers in "${col}" (|z-score| > 3)`,
        // Missing and text cells aren't outliers, so the fix leaves them in.
        fixQuery: `SELECT * FROM data WHERE TYPEOF(${name}) <> 'number' OR ${name} BETWEEN ${low} AND ${high}`,
        viewQuery: `SELECT * FROM data WHERE ${name} < ${low} OR ${name} > ${high} ORDER BY ${name} DESC`,
        rule: { low, high, side: outliers.every(v => v > high) ? 'high' : outliers.every(v => v < low) ? 'low' : 'both' }
      };
    })
    .filter(Boolean);
}

export function detectHighCardinality(data, stringColumns) {
  if (!data.length || !stringColumns.length) return [];
  return stringColumns
    .map(col => {
      const unique = new Set(data.map(r => r[col]).filter(v => !isMissing(v))).size;
      const pct = percent(unique, data.length);
      if (pct < 80 || unique < 20) return null;
      // An ID is meant to be different in every row, so that is no problem.
      const isId = isIdName(col) || (unique === data.length && data.every(r => !/\s/.test(r[col].trim())));
      if (isId) return null;
      const name = quoteIdent(col);
      return {
        type: 'high_cardinality',
        column: col,
        uniqueCount: unique,
        pct,
        severity: 'info', // Normal for names and free text.
        label: `High cardinality in "${col}" — ${unique} unique values (${pct}%)`,
        viewQuery: `SELECT COUNT(*) AS total_rows, COUNT(DISTINCT ${name}) AS unique_values FROM data`,
        fixQuery: `SELECT ${name}, COUNT(*) AS row_count FROM data GROUP BY ${name} ORDER BY COUNT(*) DESC LIMIT 20`,
        note: 'Grouping by it gives almost one group per row'
      };
    })
    .filter(Boolean);
}

export function detectInconsistentCategories(data, stringColumns) {
  if (!data.length || !stringColumns.length) return [];
  return stringColumns.flatMap(col => {
    const spellings = new Set(data.map(r => r[col]).filter(v => !isMissing(v)));
    if (spellings.size > 100) return [];
    const normalized = new Map();
    spellings.forEach(raw => {
      const key = String(raw).trim().toLowerCase();
      if (!normalized.has(key)) normalized.set(key, []);
      normalized.get(key).push(raw);
    });
    const inconsistent = [...normalized.values()].filter(s => s.length > 1);
    if (!inconsistent.length) return [];
    const counts = new Map();
    data.forEach(r => counts.set(r[col], (counts.get(r[col]) ?? 0) + 1));
    const usualFirst = inconsistent.map(s => [...s].sort((a, b) => counts.get(b) - counts.get(a)));
    const example = inconsistent[0].slice(0, 2).map(v => `"${cutQuote(v)}"`).join(' vs ');
    const name = quoteIdent(col);
    const clean = `LOWER(TRIM(${name}))`;
    return [{
      type: 'inconsistent_categories',
      column: col,
      groups: inconsistent.length,
      severity: 'medium',
      label: `Inconsistent casing/spacing in "${col}" — e.g., ${example}`,
      fixQuery: `SELECT ${clean} AS ${quoteIdent(`${col}_clean`)}, COUNT(*) AS row_count FROM data GROUP BY ${clean} ORDER BY COUNT(*) DESC`,
      viewQuery: `SELECT ${name}, COUNT(*) AS row_count FROM data GROUP BY ${name} ORDER BY ${clean}`,
      note: 'Use LOWER(TRIM(...)) to normalize before aggregating',
      rule: { example: usualFirst[0].slice(0, 2), unusual: usualFirst.flatMap(s => s.slice(1)) }
    }];
  });
}

/**
 * Run all checks. Returns { issues, score, summary }.
 * @param {Array<Object>} data       - parsed CSV rows
 * @param {Array<string>} columns    - column names
 * @param {Object}        columnTypes - { col: 'number'|'string'|'date' }
 * @param {Object}        shape      - longLines, shortLines, shortWidths, rowLines and extraColumns from parseCSV(), mixedDates from dataset.js
 */
export function runQualityChecks(data, columns, columnTypes, shape = {}) {
  if (!data?.length) {
    return {
      issues: [],
      score: 100,
      summary: { total: 0, high: 0, medium: 0, low: 0, info: 0, score: 100 },
    };
  }

  const totalRows = data.length;
  const numeric = columns.filter(c => columnTypes[c] === 'number' && !isIdName(c) && !isYearName(c));
  const strings = columns.filter(c => columnTypes[c] === 'string');

  const indexOf = new Map(shape.rowLines?.map((line, i) => [line, i]));
  const endsAt = new Map(shape.shortLines?.map((line, k) => [indexOf.get(line), shape.shortWidths[k]]));

  const all = [
    ...detectRowShape(shape, data, columns),
    // Extra columns are blank for every normal row, which is no second problem.
    ...detectMissing(data, columns.filter(c => !shape.extraColumns?.includes(c)), { endsAt, rowLines: shape.rowLines }),
    ...detectMixedDates(shape.mixedDates ?? [], totalRows),
    detectDuplicates(data, columns),
    ...detectTypeIssues(data, columnTypes),
    ...detectLeadingZeros(data, columnTypes),
    ...detectOutliers(data, numeric),
    ...detectHighCardinality(data, strings),
    ...detectInconsistentCategories(data, strings)
  ].filter(Boolean);

  const order = { high: 0, medium: 1, low: 2, info: 3 };
  all.sort((a, b) => order[a.severity] - order[b.severity] || KIND_ORDER.indexOf(a.type) - KIND_ORDER.indexOf(b.type));

  const deductions = all.reduce((s, i) => s + SEVERITY_POINTS[i.severity], 0);
  const score = Math.max(0, 100 - deductions);

  const getAffectedRows = (issue) => {
    if (!issue || typeof issue !== "object") return 0;
    if (Number.isFinite(issue.rowCount)) return issue.rowCount;
    if (Number.isFinite(issue.missingCount)) return issue.missingCount;
    if (Number.isFinite(issue.duplicateCount)) return issue.duplicateCount;
    if (Number.isFinite(issue.badValueCount)) return issue.badValueCount;
    if (Number.isFinite(issue.outlierCount)) return issue.outlierCount;

    // These issues apply to the column as a whole (not a specific subset of rows).
    if (issue.type === "high_cardinality") return totalRows;
    if (issue.type === "inconsistent_categories") return totalRows;

    return 0;
  };

  const mappedIssues = all.map((i, idx) => {
    const column = typeof i.column === "string" && i.column ? i.column : "*";
    const issue = String(i.type || "issue");
    const description = [i.label, i.note].filter(Boolean).join(" — ");
    const sql = String(i.fixQuery || i.viewQuery || "SELECT * FROM data LIMIT 10");
    const severity = i.severity;
    const id = `${issue}:${column}:${idx}`;
    const affectedRows = getAffectedRows(i);
    const affectedPercentage = ((affectedRows / totalRows) * 100).toFixed(1);
    const viewSql = String(i.viewQuery || sql);
    return { id, column, issue, severity, description, sql, viewSql, pct: i.pct, affectedRows, affectedPercentage, rule: i.rule };
  });

  const summary = {
    total: mappedIssues.filter(i => i.severity !== 'info').length, // Problems. The rest is good to know.
    high: mappedIssues.filter(i => i.severity === 'high').length,
    medium: mappedIssues.filter(i => i.severity === 'medium').length,
    low: mappedIssues.filter(i => i.severity === 'low').length,
    info: mappedIssues.filter(i => i.severity === 'info').length,
    score
  };

  return { issues: mappedIssues, score, summary };
}
