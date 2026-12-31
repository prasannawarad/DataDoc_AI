/**
 * In-browser SQL engine. sqlParser.js turns the text into a tree; this file checks names against
 * the tables, turns each expression into a small function, and runs the clauses in SQL order:
 * JOIN, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, LIMIT.
 *
 * Two rules worth knowing:
 * - Empty cells and the text "null" are NULL. As in standard SQL, a comparison with NULL is
 *   neither true nor false, so the row is left out.
 * - Anything the engine can't do throws a clear error. It never guesses.
 */
import { compareForSort, comparable, currencyOf, equalityKey, hasLeadingZero, isMissing, rowKey, tidy, toDate, toNumber } from "./values.js";
import { exprToSql, mapExpr, parseSql, someExpr } from "./sqlParser.js";

const MAX_JOINED_ROWS = 1_000_000;

/**
 * @param {Array<Object>} rows     the main table, called "data" in SQL
 * @param {Array<string>} columns  its column names
 * @param {string} query           one SELECT statement
 * @param {{ tables?: Object<string, {rows, columns}> }} [options] more tables, by name
 * @returns {{ rows: Array<Object>, columns: Array<string>, sourceColumns: Object<string, string> }}
 *   sourceColumns says which column a result column (or its MIN or MAX) comes from, so MAX(year) AS y still shows as a year
 */
export function executeQuery(rows, columns, query, { tables = {} } = {}) {
  const q = parseSql(query);
  const available = { ...tables, data: { rows, columns } };
  const scope = [q.from, q.join].filter(Boolean).map((ref) => openTable(ref, available));
  if (scope.length === 2 && scope[0].name.toLowerCase() === scope[1].name.toLowerCase()) {
    throw new Error(`Give each "${scope[0].name}" in the JOIN its own short name, such as a and b.`);
  }

  // Resolve names first, so a mistake is reported even when no rows match.
  const items = q.items.flatMap((item) => expandItem(item, scope));
  const output = nameOutput(items, scope);
  const aliases = new Map(items.filter((i) => i.alias).map((i) => [i.alias.toLowerCase(), i.expr]));
  const where = q.where && resolve(q.where, scope);
  const groupBy = q.groupBy.map((expr) => pickPosition(expr, items, "GROUP BY") ?? resolveGroupKey(expr, scope, aliases));
  const having = q.having && resolve(q.having, scope, aliases);
  const orderBy = q.orderBy.map(({ expr, desc }) => ({
    expr: pickPosition(expr, items, "ORDER BY") ?? resolve(expr, scope, aliases),
    desc,
  }));

  const hasAggregate = (expr) => someExpr(expr, (n) => n.t === "agg");
  if (groupBy.some(hasAggregate)) throw new Error("GROUP BY can't contain SUM, COUNT or other aggregates.");
  const grouped = groupBy.length > 0 || having !== null || [...items, ...orderBy].some((i) => hasAggregate(i.expr));
  if (q.distinct) {
    const selected = new Set(items.map((i) => signature(i.expr)));
    if (orderBy.some((o) => !selected.has(signature(o.expr)))) throw new Error("With SELECT DISTINCT, ORDER BY can only use selected columns.");
  }

  const keep = where && compile(where);
  const keys = groupBy.map((expr) => compile(expr));
  const groupKeys = grouped ? groupBy.map(signature) : null;
  const keepGroup = having && compile(having, groupKeys);
  const select = items.map((i) => compile(i.expr, groupKeys));
  const order = orderBy.map((o) => ({ get: compile(o.expr, groupKeys), desc: o.desc }));

  // From here on each source row is an array holding one row per table.
  let source = scope.length === 2 ? innerJoin(scope, resolve(q.join.on, scope)) : scope[0].rows.map((r) => [r]);
  if (keep) source = source.filter((r) => keep(r) === true);
  if (grouped) source = makeGroups(source, keys);
  if (keepGroup) source = source.filter((g) => keepGroup(g) === true);

  let result = source.map((r) => ({
    values: select.map((get) => settle(get(r))),
    sortKeys: order.map((o) => comparable(o.get(r))),
  }));
  if (q.distinct) {
    const seen = new Set();
    result = result.filter(({ values }) => {
      const key = rowKey(values);
      return !seen.has(key) && seen.add(key);
    });
  }
  if (order.length) {
    result.sort((a, b) => {
      for (let i = 0; i < order.length; i++) {
        const cmp = compareForSort(a.sortKeys[i], b.sortKeys[i]);
        // Missing values stay last in both directions.
        if (cmp) return order[i].desc && a.sortKeys[i] && b.sortKeys[i] ? -cmp : cmp;
      }
      return 0;
    });
  }
  const start = q.offset ?? 0;
  if (start || q.limit !== null) result = result.slice(start, q.limit === null ? undefined : start + q.limit);

  return {
    columns: output,
    rows: result.map(({ values }) => Object.fromEntries(output.map((name, i) => [name, values[i]]))),
    sourceColumns: Object.fromEntries(items.map(({ expr }, i) => [output[i], sourceColumn(expr)]).filter(([, source]) => source)),
  };
}

// ---------------------------------------------------------------- names

function openTable(ref, available) {
  const name = Object.keys(available).find((n) => n.toLowerCase() === ref.table.toLowerCase());
  if (!name) throw new Error(`Unknown table "${ref.table}". Available: ${Object.keys(available).reverse().join(", ")}.`);
  const table = available[name];
  return { name: ref.alias ?? name, rows: table.rows, columns: table.columns };
}

/** Exact match first, then any case. Returns the real header, or undefined. */
function findColumn(columns, name) {
  if (columns.includes(name)) return name;
  const matches = columns.filter((c) => c.toLowerCase() === name.toLowerCase());
  if (matches.length > 1) throw new Error(`"${name}" could mean ${matches.map((m) => `"${m}"`).join(" or ")}. Match the upper and lower case exactly.`);
  return matches[0];
}

function resolveColumn(node, scope) {
  let candidates = scope.map((table, index) => ({ ...table, index }));
  let name = node.name;
  if (node.table) {
    const named = candidates.filter((t) => t.name.toLowerCase() === node.table.toLowerCase());
    if (named.length) candidates = named;
    else name = `${node.table}.${node.name}`; // A header may itself contain a dot.
  }
  const found = candidates
    .map((t) => ({ t: "col", index: t.index, name: findColumn(t.columns, name) }))
    .filter((c) => c.name !== undefined);
  if (found.length === 1) return found[0];
  if (found.length > 1) throw new Error(`"${name}" is in both tables. Write ${scope.map((t) => `${t.name}.${name}`).join(" or ")}.`);
  if (!node.table && !node.quoted && /^(true|false)$/i.test(name)) return { t: "str", v: name };
  const hint = node.quoted ? " Text values go in single quotes." : ` Available: ${candidates.flatMap((t) => t.columns).join(", ")}.`;
  throw new Error(`Unknown column "${name}".${hint}`);
}

/** Replaces column names with their table and real header, and (outside aggregates) SELECT aliases with what they stand for. */
function resolve(expr, scope, aliases = new Map()) {
  return mapExpr(expr, (node) => {
    if (node.t === "agg") {
      if (node.arg && someExpr(node.arg, (n) => n.t === "agg")) throw new Error("An aggregate can't contain another aggregate.");
      return { ...node, arg: node.arg && resolve(node.arg, scope) };
    }
    if (node.t !== "col") return null;
    return (!node.table && aliases.get(node.name.toLowerCase())) || resolveColumn(node, scope);
  });
}

/** In GROUP BY a real column wins over an alias of the same name, as in PostgreSQL. */
function resolveGroupKey(expr, scope, aliases) {
  const isColumn = expr.t === "col" && scope.some((t) => findColumn(t.columns, expr.name));
  return resolve(expr, scope, isColumn ? undefined : aliases);
}

/** GROUP BY 1 and ORDER BY 2 mean "the first / second selected column". */
function pickPosition(expr, items, clause) {
  if (expr.t !== "num") return undefined;
  const item = items[expr.v - 1];
  if (!item) throw new Error(`${clause} ${expr.v} doesn't match a selected column.`);
  return item.expr;
}

function expandItem(item, scope) {
  if (!item.star) return [{ ...item, expr: resolve(item.expr, scope), source: item.expr }];
  const tables = scope.map((t, index) => ({ ...t, index })).filter((t) => !item.table || t.name.toLowerCase() === item.table.toLowerCase());
  if (!tables.length) throw new Error(`Unknown table "${item.table}".`);
  return tables.flatMap((t) => t.columns.map((name) => ({ expr: { t: "col", index: t.index, name } })));
}

/** Column names for the result. A repeated name gets its table in front, or a number after it. */
function nameOutput(items, scope) {
  const used = new Set();
  return items.map(({ expr, alias, source, text }) => {
    let name = alias ?? defaultName(expr, source, text);
    if (used.has(name) && !alias && expr.t === "col" && scope.length > 1) name = `${scope[expr.index].name}.${name}`;
    const base = name;
    for (let n = 2; used.has(name); n++) name = `${base}_${n}`;
    used.add(name);
    return name;
  });
}

function defaultName(expr, source, text) {
  if (expr.t === "col") return expr.name;
  if (expr.t !== "agg" || (expr.arg && expr.arg.t !== "col")) return text ?? exprToSql(source);
  return `${expr.fn.toLowerCase()}_${expr.distinct ? "distinct_" : ""}${expr.arg ? expr.arg.name : "*"}`;
}

function sourceColumn(expr) {
  const inner = expr.t === "agg" && ["MIN", "MAX"].includes(expr.fn) ? expr.arg : expr;
  return inner?.t === "col" ? inner.name : null;
}

const signature = (expr) => JSON.stringify(expr);

// ---------------------------------------------------------------- join and group

function innerJoin(scope, on) {
  const pairs = [];
  (function collect(node) {
    if (node.t === "and") return collect(node.l), collect(node.r);
    const columnsOfEachTable = node.t === "cmp" && node.op === "=" && node.l.t === "col" && node.r.t === "col" && node.l.index !== node.r.index;
    if (!columnsOfEachTable) throw new Error("JOIN ... ON must compare a column of one table with a column of the other, such as a.id = b.id.");
    pairs.push(node.l.index === 0 ? [node.l.name, node.r.name] : [node.r.name, node.l.name]);
  })(on);

  // Hash join: index the right table by key, then look up each left row.
  const joinKey = (row, side) => {
    const parts = pairs.map((pair) => equalityKey(row[pair[side]]));
    return parts.includes(null) ? null : JSON.stringify(parts);
  };
  const index = new Map();
  for (const row of scope[1].rows) {
    const key = joinKey(row, 1);
    if (key === null) continue;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(row);
  }
  const joined = [];
  for (const left of scope[0].rows) {
    const key = joinKey(left, 0);
    for (const right of (key !== null && index.get(key)) || []) joined.push([left, right]);
    if (joined.length > MAX_JOINED_ROWS) throw new Error("This JOIN makes more than a million rows. The key probably repeats in both tables.");
  }
  return joined;
}

function makeGroups(rows, keys) {
  if (!keys.length) return [{ keys: [], rows }]; // The whole table is one group, even when it's empty.
  const groups = new Map();
  for (const row of rows) {
    const values = keys.map((get) => settle(get(row)));
    const id = rowKey(values);
    if (!groups.has(id)) groups.set(id, { keys: values, rows: [] });
    groups.get(id).rows.push(row);
  }
  return [...groups.values()];
}

// ---------------------------------------------------------------- expressions

/**
 * Turns a resolved expression into a function of a source row. With groupKeys it becomes a
 * function of a group, where only grouped expressions and aggregates are allowed.
 * Conditions return true, false or null (unknown).
 */
function compile(node, groupKeys = null) {
  if (groupKeys) {
    const i = groupKeys.indexOf(signature(node));
    if (i >= 0) return (group) => group.keys[i];
  }
  const sub = (child) => compile(child, groupKeys);
  switch (node.t) {
    case "num":
    case "str": return () => node.v;
    case "null": return () => null;
    case "col": {
      const { index, name } = node;
      if (groupKeys) throw new Error(`"${name}" must be in GROUP BY or inside an aggregate such as SUM or COUNT.`);
      return (row) => (isMissing(row[index][name]) ? null : row[index][name]);
    }
    case "agg": {
      if (!groupKeys) throw new Error(`${node.fn} can't be used in WHERE. Use HAVING.`);
      const get = node.arg ? compile(node.arg) : () => 1;
      return (group) => aggregate(node, group.rows.map(get));
    }
    case "neg": {
      const get = sub(node.e);
      return (r) => arithmetic("-", 0, get(r));
    }
    case "bin": {
      const [l, r] = [sub(node.l), sub(node.r)];
      return (row) => arithmetic(node.op, l(row), r(row));
    }
    case "fn": return compileFunction(node, sub);
    case "and": {
      const [l, r] = [sub(node.l), sub(node.r)];
      return (row) => and(l(row), r(row));
    }
    case "or": {
      const [l, r] = [sub(node.l), sub(node.r)];
      return (row) => not(and(not(l(row)), not(r(row))));
    }
    case "not": {
      const get = sub(node.e);
      return (row) => not(get(row));
    }
    case "isNull": {
      const get = sub(node.e);
      return (row) => isMissing(get(row));
    }
    case "cmp": return compileComparison(node, sub);
    case "in": {
      const tests = node.list.map((item) => compileComparison({ op: "=", l: node.e, r: item }, sub));
      return (row) => not(tests.reduce((all, test) => and(all, not(test(row))), true));
    }
    case "between": {
      const [get, lo, hi] = [node.e, node.lo, node.hi].map(sub);
      return (row) => {
        const v = get(row);
        return and(compare(">=", v, lo(row)), compare("<=", v, hi(row)));
      };
    }
    case "like": {
      const [get, pattern] = [sub(node.l), sub(node.r)];
      const constant = node.r.t === "str" ? likeMatcher(node.r.v) : null;
      return (row) => {
        const v = get(row);
        const p = pattern(row);
        return v === null || p === null ? null : (constant ?? likeMatcher(p))(v);
      };
    }
    default: throw new Error(`Unsupported expression: ${node.t}.`);
  }
}

const not = (v) => (v === null ? null : !v);
const and = (a, b) => (a === false || b === false ? false : a === null || b === null ? null : true);

/** Comparing with '' or 'null' asks "is it missing?", because those cells are NULL here. */
function compileComparison({ op, l, r }, sub) {
  for (const [literal, other] of [[l, r], [r, l]]) {
    if (literal.t === "str" && isMissing(literal.v) && (op === "=" || op === "!=")) {
      const get = sub(other);
      return (row) => isMissing(get(row)) === (op === "=");
    }
  }
  const [left, right] = [sub(l), sub(r)];
  return (row) => compare(op, left(row), right(row));
}

/** Full precision is kept while calculating; rounding noise goes only when a value is compared, grouped or shown. */
const settle = (v) => (typeof v === "number" ? tidy(v) : v);

function compare(op, left, right) {
  let a = comparable(left);
  let b = comparable(right);
  if (!a || !b) return null;
  const areTexts = typeof left === "string" && typeof right === "string";
  // "007" isn't "7" and "$5" isn't "€5", though both equal the bare numbers 7 and 5.
  if (areTexts && (op === "=" || op === "!=")) return (equalityKey(left) === equalityKey(right)) === (op === "=");
  if (areTexts && a.kind === 0 && b.kind === 0 && currencyOf(left) && currencyOf(right) && currencyOf(left) !== currencyOf(right)) return null;
  if (op === "=" || op === "!=") return (a.kind === b.kind && a.value === b.value) === (op === "=");
  if (a.kind !== b.kind) {
    if (a.kind === 0 || b.kind === 0) return null; // "N/A" is neither above nor below 100.
    a = { kind: 2, value: String(left).toLowerCase() };
    b = { kind: 2, value: String(right).toLowerCase() };
  }
  const order = compareForSort(a, b);
  switch (op) {
    case "<": return order < 0;
    case "<=": return order <= 0;
    case ">": return order > 0;
    default: return order >= 0;
  }
}

/**
 * % is any text and _ is one character; everything else is literal. Ignores case.
 * On a mismatch it goes back only to the latest %, so it can't blow up the way a regex can.
 */
function likeMatcher(pattern) {
  const p = Array.from(String(pattern).toLowerCase());
  return (value) => {
    const text = Array.from(String(value).toLowerCase());
    let t = 0;
    let i = 0;
    let percent = -1; // Where the latest % is, and how much text it has taken so far.
    let taken = 0;
    while (t < text.length) {
      if (p[i] === "%") {
        percent = i++;
        taken = t;
      } else if (i < p.length && (p[i] === "_" || p[i] === text[t])) {
        i++;
        t++;
      } else if (percent >= 0) {
        i = percent + 1;
        t = ++taken;
      } else return false;
    }
    while (p[i] === "%") i++;
    return i === p.length;
  };
}

const finite = (n) => (Number.isFinite(n) ? n : null);

function arithmetic(op, left, right) {
  const a = toNumber(left);
  const b = toNumber(right);
  if (a === null || b === null) return null;
  switch (op) {
    case "+": return finite(a + b);
    case "-": return finite(a - b);
    case "*": return finite(a * b);
    default: return b === 0 ? null : finite(a / b);
  }
}

/** Neumaier's sum: carries the lost low digits along, so adding 0.1 a thousand times gives 100. */
function sum(numbers) {
  let total = 0;
  let lost = 0;
  for (const n of numbers) {
    const next = total + n;
    lost += Math.abs(total) >= Math.abs(n) ? total - next + n : n - next + total;
    total = next;
  }
  return total + lost;
}

function aggregate({ fn, distinct }, all) {
  let values = all.filter((v) => !isMissing(v));
  if (distinct) values = [...new Map(values.map((v) => [String(v), v])).values()];
  if (fn === "COUNT") return values.length;

  // Text in a number column (such as "N/A") is skipped.
  const numbers = values.map(toNumber).filter((n) => n !== null);
  if (fn === "SUM") return numbers.length ? finite(sum(numbers)) : null;
  if (fn === "AVG") return numbers.length ? finite(sum(numbers) / numbers.length) : null;

  // MIN and MAX also work on dates and text, unless the values are mostly numbers.
  // Codes such as "00501" are compared by value but returned as written.
  const isMostlyNumbers = numbers.length * 2 >= values.length;
  let candidates = isMostlyNumbers ? numbers : values;
  if (isMostlyNumbers && values.some(hasLeadingZero)) candidates = values.filter((v) => toNumber(v) !== null);
  const direction = fn === "MIN" ? 1 : -1;
  let best = null;
  for (const value of candidates) {
    const key = comparable(value);
    if (!best || compareForSort(key, best.key) * direction < 0) best = { value, key };
  }
  return best && best.value;
}

const DAY = 86_400_000;
const TRUNCATE = {
  year: (d) => Date.UTC(d.getUTCFullYear(), 0, 1),
  quarter: (d) => Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1),
  month: (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1),
  week: (d) => Math.floor(d.getTime() / DAY) * DAY - ((d.getUTCDay() + 6) % 7) * DAY, // Weeks start on Monday.
  day: (d) => Math.floor(d.getTime() / DAY) * DAY,
};

function compileFunction({ name, args }, sub) {
  const [first, second] = args.map(sub);
  const onText = (change) => (row) => {
    const v = first(row);
    return v === null ? null : change(String(v));
  };
  switch (name) {
    case "LOWER": return onText((s) => s.toLowerCase());
    case "UPPER": return onText((s) => s.toUpperCase());
    case "TRIM": return onText((s) => s.trim());
    case "ABS": return (row) => {
      const n = toNumber(first(row));
      return n === null ? null : Math.abs(n);
    };
    case "ROUND": return (row) => {
      const n = toNumber(first(row));
      const digits = second ? toNumber(second(row)) : 0;
      if (n === null || digits === null) return null;
      const scale = 10 ** digits;
      return finite((Math.sign(n) * Math.round(tidy(Math.abs(n) * scale))) / scale); // Halves go away from zero.
    };
    case "TYPEOF": return (row) => {
      const v = first(row);
      return isMissing(v) ? "missing" : toNumber(v) === null ? "text" : "number";
    };
    case "DATE_TRUNC": {
      const unit = args[0].t === "str" && args[0].v.toLowerCase();
      const truncate = Object.hasOwn(TRUNCATE, unit || "") && TRUNCATE[unit];
      if (!truncate) throw new Error(`DATE_TRUNC needs one of ${Object.keys(TRUNCATE).map((u) => `'${u}'`).join(", ")} first.`);
      return (row) => {
        const ms = toDate(second(row));
        return ms === null ? null : new Date(truncate(new Date(ms))).toISOString().slice(0, 10);
      };
    }
    default: throw new Error(`${name} is not supported.`);
  }
}
