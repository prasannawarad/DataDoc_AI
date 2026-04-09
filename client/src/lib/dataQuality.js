/**
 * dataQuality.js — DataDoc AI Data Quality Engine
 * Detects: missing values, duplicates, type mismatches,
 * numeric outliers (z-score), high-cardinality, inconsistent categories.
 *
 * Usage: import { runQualityChecks } from '../lib/dataQuality';
 *        const report = runQualityChecks(data, columns, columnTypes);
 */

export function detectMissing(data, columns) {
  const total = data.length;
  if (!total) return [];

  return columns
    .map(col => {
      const missingCount = data.filter(row => {
        const v = row[col];
        return v === null || v === undefined || v === '' ||
               (typeof v === 'string' && v.trim().toLowerCase() === 'null');
      }).length;
      if (missingCount === 0) return null;

      const pct = parseFloat(((missingCount / total) * 100).toFixed(1));
      return {
        type: 'missing',
        column: col,
        missingCount,
        pct,
        severity: pct >= 20 ? 'high' : pct >= 5 ? 'medium' : 'low',
        label: `${pct}% missing in "${col}"`,
        fixQuery: `SELECT * FROM data WHERE ${col} IS NOT NULL`,
        viewQuery: `SELECT COUNT(*) as missing_count FROM data WHERE ${col} IS NULL`
      };
    })
    .filter(Boolean);
}

export function detectDuplicates(data) {
  if (!data.length) return null;
  const seen = new Map();
  let dupCount = 0;
  data.forEach(row => {
    const key = JSON.stringify(row);
    seen.has(key) ? dupCount++ : seen.set(key, true);
  });
  if (!dupCount) return null;
  const pct = parseFloat(((dupCount / data.length) * 100).toFixed(1));
  return {
    type: 'duplicates',
    duplicateCount: dupCount,
    pct,
    severity: pct >= 10 ? 'high' : pct >= 2 ? 'medium' : 'low',
    label: `${dupCount} duplicate rows (${pct}%)`,
    fixQuery: `SELECT DISTINCT * FROM data`,
    viewQuery: `SELECT *, COUNT(*) AS occurrences FROM data GROUP BY * HAVING COUNT(*) > 1`
  };
}

export function detectTypeIssues(data, columnTypes) {
  if (!data.length || !columnTypes) return [];
  return Object.entries(columnTypes)
    .filter(([, t]) => t === 'number')
    .map(([col]) => {
      const bad = data
        .map(r => r[col])
        .filter(v => v !== null && v !== undefined && v !== '' && isNaN(Number(v)));
      if (!bad.length) return null;
      const pct = parseFloat(((bad.length / data.length) * 100).toFixed(1));
      const examples = [...new Set(bad)].slice(0, 3).join('", "');
      return {
        type: 'type_mismatch',
        column: col,
        badValueCount: bad.length,
        pct,
        severity: pct >= 10 ? 'high' : pct >= 2 ? 'medium' : 'low',
        label: `Type mismatch in "${col}" — ${bad.length} non-numeric values (e.g. "${examples}")`,
        fixQuery: `SELECT * FROM data WHERE TYPEOF(${col}) = 'text'`,
        viewQuery: `SELECT ${col}, COUNT(*) as count FROM data GROUP BY ${col} ORDER BY count DESC LIMIT 20`
      };
    })
    .filter(Boolean);
}

export function detectOutliers(data, numericColumns) {
  if (!data.length || !numericColumns.length) return [];
  return numericColumns
    .map(col => {
      const vals = data.map(r => parseFloat(r[col])).filter(v => !isNaN(v));
      if (vals.length < 10) return null;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const std = Math.sqrt(vals.map(v => (v - mean) ** 2).reduce((a, b) => a + b, 0) / vals.length);
      if (std === 0) return null;
      const outliers = vals.filter(v => Math.abs((v - mean) / std) > 3);
      if (!outliers.length) return null;
      const pct = parseFloat(((outliers.length / vals.length) * 100).toFixed(1));
      const threshold = (3 * std).toFixed(2);
      return {
        type: 'outlier',
        column: col,
        outlierCount: outliers.length,
        pct,
        mean: parseFloat(mean.toFixed(2)),
        std: parseFloat(std.toFixed(2)),
        severity: pct >= 5 ? 'high' : pct >= 1 ? 'medium' : 'low',
        label: `${outliers.length} outliers in "${col}" (|z-score| > 3)`,
        fixQuery: `SELECT * FROM data WHERE ABS(${col} - ${mean.toFixed(2)}) <= ${threshold}`,
        viewQuery: `SELECT MIN(${col}), MAX(${col}), AVG(${col}), COUNT(*) FROM data`
      };
    })
    .filter(Boolean);
}

export function detectHighCardinality(data, stringColumns) {
  if (!data.length || !stringColumns.length) return [];
  return stringColumns
    .map(col => {
      const unique = new Set(data.map(r => r[col])).size;
      const pct = parseFloat(((unique / data.length) * 100).toFixed(1));
      if (pct < 80 || unique < 20) return null;
      return {
        type: 'high_cardinality',
        column: col,
        uniqueCount: unique,
        pct,
        severity: pct > 95 ? 'medium' : 'low',
        label: `High cardinality in "${col}" — ${unique} unique values (${pct}%)`,
        viewQuery: `SELECT ${col}, COUNT(*) AS count FROM data GROUP BY ${col} ORDER BY count DESC LIMIT 20`,
        fixQuery: `SELECT ${col}, COUNT(*) AS count FROM data GROUP BY ${col} ORDER BY count DESC LIMIT 20`,
        note: 'May be a free-text or ID column — verify before using in GROUP BY'
      };
    })
    .filter(Boolean);
}

export function detectInconsistentCategories(data, stringColumns) {
  if (!data.length || !stringColumns.length) return [];
  return stringColumns.flatMap(col => {
    const unique = new Set(data.map(r => r[col])).size;
    if (unique > 100) return [];
    const normalized = new Map();
    data.forEach(r => {
      const raw = String(r[col] || '');
      const key = raw.trim().toLowerCase();
      if (!normalized.has(key)) normalized.set(key, new Set());
      normalized.get(key).add(raw);
    });
    const inconsistent = [...normalized.values()].filter(s => s.size > 1);
    if (!inconsistent.length) return [];
    const example = [...inconsistent[0]].slice(0, 2).map(v => `"${v}"`).join(' vs ');
    return [{
      type: 'inconsistent_categories',
      column: col,
      groups: inconsistent.length,
      severity: 'medium',
      label: `Inconsistent casing/spacing in "${col}" — e.g., ${example}`,
      fixQuery: `SELECT TRIM(LOWER(${col})) AS ${col}_clean, COUNT(*) FROM data GROUP BY ${col}_clean`,
      viewQuery: `SELECT ${col}, COUNT(*) AS count FROM data GROUP BY ${col} ORDER BY count DESC`,
      note: 'Use TRIM(LOWER(...)) to normalize before aggregating'
    }];
  });
}

/**
 * Run all checks. Returns { issues, score, summary }.
 * @param {Array<Object>} data       - parsed CSV rows
 * @param {Array<string>} columns    - column names
 * @param {Object}        columnTypes - { col: 'number'|'string'|'date' }
 */
export function runQualityChecks(data, columns, columnTypes) {
  if (!data?.length) {
    return {
      issues: [],
      score: 100,
      summary: { total: 0, high: 0, medium: 0, low: 0, score: 100 },
    };
  }

  const totalRows = data.length;
  const numeric = columns.filter(c => columnTypes[c] === 'number');
  const strings = columns.filter(c => columnTypes[c] === 'string');

  const all = [
    ...detectMissing(data, columns),
    detectDuplicates(data),
    ...detectTypeIssues(data, columnTypes),
    ...detectOutliers(data, numeric),
    ...detectHighCardinality(data, strings),
    ...detectInconsistentCategories(data, strings)
  ].filter(Boolean);

  const order = { high: 0, medium: 1, low: 2 };
  all.sort((a, b) => order[a.severity] - order[b.severity]);

  const deductions = all.reduce((s, i) => s + (i.severity === 'high' ? 15 : i.severity === 'medium' ? 7 : 3), 0);
  const score = Math.max(0, 100 - deductions);

  const getAffectedRows = (issue) => {
    if (!issue || typeof issue !== "object") return 0;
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
    const severity = i.severity === "high" || i.severity === "medium" || i.severity === "low" ? i.severity : "low";
    const id = `${issue}:${column}:${idx}`;
    const affectedRows = getAffectedRows(i);
    const affectedPercentage = ((affectedRows / totalRows) * 100).toFixed(1);
    return { id, column, issue, severity, description, sql, affectedRows, affectedPercentage };
  });

  const summary = {
    total: mappedIssues.length,
    high: mappedIssues.filter(i => i.severity === 'high').length,
    medium: mappedIssues.filter(i => i.severity === 'medium').length,
    low: mappedIssues.filter(i => i.severity === 'low').length,
    score
  };

  return { issues: mappedIssues, score, summary };
}
