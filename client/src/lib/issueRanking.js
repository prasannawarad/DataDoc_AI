/**
 * issueRanking.js
 * System-first issue prioritization for DataDoc AI.
 *
 * Prioritizes:
 * - severity: high > medium > low
 * - columns likely used in queries (based on queryHistory SQL)
 * - percent impact (when available on issue.pct)
 */

import { isReserved, tokenize } from "./sqlParser.js";

const SEV_WEIGHT = { high: 3, medium: 2, low: 1, info: 0 };

export function extractColumnsFromSql(sql) {
  if (!sql) return [];
  try {
    const names = tokenize(String(sql))
      .filter((t) => t.type === "quoted" || (t.type === "ident" && !isReserved(t.value) && t.value !== "data"))
      .map((t) => t.value);
    return [...new Set(names)];
  } catch {
    return []; // Broken SQL uses no columns.
  }
}

export function getColumnsUsedInQueries(queryHistory) {
  const used = new Set();
  (queryHistory || []).forEach((q) => {
    extractColumnsFromSql(q?.sql).forEach((c) => used.add(c));
  });
  return used;
}

export function rankIssues(issues, { columnsUsedInQueries } = {}) {
  const used = columnsUsedInQueries || new Set();
  const list = [...(issues || [])];

  list.sort((a, b) => {
    const aSev = SEV_WEIGHT[a?.severity] || 0;
    const bSev = SEV_WEIGHT[b?.severity] || 0;
    if (aSev !== bSev) return bSev - aSev;

    const aPct = typeof a?.pct === "number" ? a.pct : 0;
    const bPct = typeof b?.pct === "number" ? b.pct : 0;

    const aUsed = a?.column && used.has(a.column) ? 1 : 0;
    const bUsed = b?.column && used.has(b.column) ? 1 : 0;
    if (aUsed !== bUsed) return bUsed - aUsed;

    // Prefer higher impact when severities tie.
    if (aPct !== bPct) return bPct - aPct;

    return String(a?.description || "").localeCompare(String(b?.description || ""));
  });

  return list;
}

