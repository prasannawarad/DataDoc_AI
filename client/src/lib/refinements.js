/**
 * Follow-up suggestions for a query, made by editing its syntax tree. No AI involved.
 *
 * getRefinements(historyEntry, columnProfile) -> [{ label, sql }]
 */
import { isMissing, toDate } from "./values.js";
import { exprToSql, mapExpr, parseSql, someExpr, toSql } from "./sqlParser.js";

const GRAINS = ["day", "week", "month", "quarter", "year"];
const TOP = 10;
const MAX_GROUP_CHIPS = 2;

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
const same = (a, b) => exprToSql(a).toLowerCase() === exprToSql(b).toLowerCase();
const isAggregate = (expr) => someExpr(expr, (n) => n.t === "agg");
const usesColumn = (expr, column) => Boolean(expr) && someExpr(expr, (n) => n.t === "col" && sameName(n.name, column));

export function getRefinements(entry, profile) {
  let query;
  try {
    query = withoutPositions(parseSql(entry.sql));
  } catch {
    return [];
  }
  const context = { query, profile: profile ?? [], result: entry.result ?? { rows: [], columns: [] } };
  // The profile describes the main table, so a query on another table only gets sorting chips.
  const aboutData = sameName(query.from.table, "data");
  const chips = [
    topTen(context),
    ...(aboutData ? [...changeGroupBy(context), changeGrain(context), filterToTopCategory(context)].flat() : []),
    flipSort(context),
  ];
  const current = toSql(query);
  const seen = new Set();
  return chips
    .filter(Boolean)
    .map(({ label, query: q }) => ({ label, sql: toSql(q) }))
    .filter(({ label, sql }) => sql !== current && !seen.has(label) && seen.add(label));
}

/** GROUP BY 1 / ORDER BY 2 would change meaning if the selected columns move, so spell them out. */
function withoutPositions(query) {
  const spell = (expr) => (expr.t === "num" && query.items[expr.v - 1]?.expr) || expr;
  return {
    ...query,
    groupBy: query.groupBy.map(spell),
    orderBy: query.orderBy.map((o) => ({ ...o, expr: spell(o.expr) })),
  };
}

/** In a join, a bare name may exist in both tables, so say which one. */
const dataColumn = (query, name) => ({ t: "col", table: query.join ? query.from.alias ?? query.from.table : null, name, quoted: true });

/** What "biggest" means here: the first aggregate, else the first number column that is shown. */
function findMeasure({ query, profile }) {
  const aggregate = query.items.find((i) => i.expr && isAggregate(i.expr));
  if (aggregate) return { expr: aggregate.alias ? { t: "col", table: null, name: aggregate.alias } : aggregate.expr, label: aggregate.alias ?? aggregate.text };
  if (query.groupBy.length || !sameName(query.from.table, "data")) return null;

  const numbers = profile.filter((p) => p.type === "number" && (p.role === "measure" || p.role === "currency"));
  const selected = query.items.find((i) => i.expr?.t === "col" && numbers.some((p) => sameName(p.column, i.expr.name)));
  if (selected) return { expr: selected.expr, label: selected.expr.name };
  const shown = query.items.some((i) => i.star) && (numbers.find((p) => p.role === "currency") ?? numbers[0]);
  return shown ? { expr: dataColumn(query, shown.column), label: shown.column } : null;
}

function topTen(context) {
  const { query, result } = context;
  if (result.rows.length <= TOP) return null;
  if (query.orderBy.length) return { label: query.orderBy[0].desc ? `Top ${TOP}` : `First ${TOP}`, query: { ...query, limit: TOP } };
  const measure = findMeasure(context);
  return measure && { label: `Top ${TOP} by ${measure.label}`, query: { ...query, orderBy: [{ expr: measure.expr, desc: true }], limit: TOP } };
}

function flipSort(context) {
  const { query, result } = context;
  if (result.rows.length < 2) return null;
  if (!query.orderBy.length) {
    const measure = findMeasure(context);
    return measure && { label: "Highest first", query: { ...query, orderBy: [{ expr: measure.expr, desc: true }] } };
  }
  const [first, ...rest] = query.orderBy;
  const label = sortsByDate(first.expr, context) ? ["Oldest first", "Newest first"] : sortsByNumber(first.expr, context) ? ["Lowest first", "Highest first"] : ["A to Z", "Z to A"];
  return { label: label[first.desc ? 0 : 1], query: { ...query, orderBy: [{ ...first, desc: !first.desc }, ...rest] } };
}

/** An ORDER BY name may be an alias; this finds the expression behind it. */
const behindAlias = (expr, query) => (expr.t === "col" && !expr.table && query.items.find((i) => i.alias && sameName(i.alias, expr.name))?.expr) || expr;

function sortsByDate(expr, { query, profile }) {
  const real = behindAlias(expr, query);
  if (real.t === "fn") return real.name === "DATE_TRUNC";
  return real.t === "col" && profile.some((p) => p.type === "date" && sameName(p.column, real.name));
}
function sortsByNumber(expr, { query, profile }) {
  const real = behindAlias(expr, query);
  if (real.t === "agg") return !["MIN", "MAX"].includes(real.fn) || sortsByNumber(real.arg, { query: { items: [] }, profile });
  if (real.t === "fn") return ["ABS", "ROUND"].includes(real.name);
  if (real.t === "col") return profile.some((p) => p.type === "number" && sameName(p.column, real.name));
  return real.t === "bin" || real.t === "neg";
}

const categories = (profile) => profile.filter((p) => p.role === "categorical" && p.distinctCount > 1);

/** Swaps the first grouped thing for another one in SELECT, GROUP BY and ORDER BY. */
function replaceGroup(query, replacement) {
  const old = query.groupBy[0];
  const oldItem = query.items.find((i) => i.expr && same(behindAlias(old, query), i.expr));
  const isOld = (node) => same(node, old) || (node.t === "col" && !node.table && oldItem?.alias && sameName(node.name, oldItem.alias));
  const swap = (expr) => mapExpr(expr, (node) => (node.t === "agg" ? node : isOld(node) ? replacement : null));
  // A column alias such as "month" would be wrong once it holds quarters.
  const grain = replacement.t === "fn" ? replacement.args[0].v : null;
  const alias = grain && oldItem?.alias && !GRAINS.includes(oldItem.alias.toLowerCase()) ? oldItem.alias : grain;
  return {
    ...query,
    items: query.items.map((i) => {
      if (!i.expr) return i;
      return i === oldItem ? { ...i, expr: replacement, alias } : { ...i, expr: swap(i.expr) };
    }),
    groupBy: [replacement, ...query.groupBy.slice(1)],
    orderBy: query.orderBy.map((o) => ({ ...o, expr: swap(o.expr) })),
  };
}

/** True when the first group also appears in HAVING, where swapping it would change the filter's meaning. */
function groupIsFiltered(query) {
  return Boolean(query.having) && someExpr(query.having, (n) => query.groupBy.some((g) => same(n, g)) || (n.t === "col" && !isAggregate(behindAlias(n, query)) && behindAlias(n, query) !== n));
}

function changeGroupBy({ query, profile }) {
  const total = !query.groupBy.length && query.items.every((i) => i.expr && isAggregate(i.expr));
  if (!query.groupBy.length && !total) return [];
  if (groupIsFiltered(query) || query.items.some((i) => i.star)) return [];
  const used = (column) => query.groupBy.some((g) => usesColumn(behindAlias(g, query), column)) || usesColumn(query.where, column);
  return categories(profile)
    .filter((p) => !used(p.column))
    .slice(0, MAX_GROUP_CHIPS)
    .map((p) => {
      const column = dataColumn(query, p.column);
      return {
        label: `By ${p.column}`,
        query: total ? { ...query, items: [{ expr: column, alias: null }, ...query.items], groupBy: [column] } : replaceGroup(query, column),
      };
    });
}

function changeGrain({ query, profile, result }) {
  if (!query.groupBy.length || groupIsFiltered(query)) return null;
  const group = behindAlias(query.groupBy[0], query);
  const isTruncated = group.t === "fn" && group.name === "DATE_TRUNC" && group.args[1].t === "col";
  const column = isTruncated ? group.args[1] : group;
  if (column.t !== "col" || !profile.some((p) => p.role === "date" && sameName(p.column, column.name))) return null;
  // Every date shown must be readable, or regrouping would quietly move rows into "missing".
  const shown = query.items.findIndex((i) => i.expr && same(i.expr, group));
  const name = result.columns[shown];
  if (shown < 0 || result.rows.some((r) => !isMissing(r[name]) && toDate(r[name]) === null)) return null;

  const now = isTruncated ? GRAINS.indexOf(String(group.args[0].v).toLowerCase()) : -1;
  const wanted = isTruncated ? [GRAINS[now - 1], GRAINS[now + 1]] : ["month"];
  return wanted.filter(Boolean).map((grain) => ({
    label: `By ${grain}`,
    query: replaceGroup(query, { t: "fn", name: "DATE_TRUNC", args: [{ t: "str", v: grain }, column] }),
  }));
}

function filterToTopCategory({ query, profile, result }) {
  if (!result.rows.length) return null;
  const free = categories(profile).filter((p) => !usesColumn(query.where, p.column));
  const grouped = (p) => query.groupBy.some((g) => usesColumn(behindAlias(g, query), p.column));
  const pick = free.find((p) => !grouped(p));
  if (!pick) return null;
  const { value } = pick.topValues[0];
  const filter = { t: "cmp", op: "=", l: dataColumn(query, pick.column), r: { t: "str", v: value } };
  return { label: `Only ${pick.column}: ${value}`, query: { ...query, where: query.where ? { t: "and", l: query.where, r: filter } : filter } };
}
