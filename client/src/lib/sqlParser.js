/**
 * SQL text -> syntax tree (parseSql) and back (toSql).
 *
 * SELECT [DISTINCT] items FROM table [[INNER] JOIN table ON a = b [AND ...]]
 * [WHERE condition] [GROUP BY list] [HAVING condition] [ORDER BY list] [LIMIT n [OFFSET n]]
 *
 * It is a recursive descent parser: one small function per precedence level, loosest first
 * (OR, AND, NOT, comparison, + -, * /, single value).
 */

export const AGGREGATES = ["COUNT", "SUM", "AVG", "MIN", "MAX"];

/** Scalar functions and how many arguments each takes. */
export const FUNCTIONS = {
  LOWER: [1, 1],
  UPPER: [1, 1],
  TRIM: [1, 1],
  ABS: [1, 1],
  ROUND: [1, 2],
  TYPEOF: [1, 1],
  DATE_TRUNC: [2, 2],
};

const RESERVED = new Set(
  ("SELECT DISTINCT FROM WHERE GROUP BY HAVING ORDER LIMIT OFFSET AS AND OR NOT LIKE ILIKE IN BETWEEN IS NULL " +
    "JOIN INNER LEFT RIGHT FULL OUTER CROSS NATURAL ON USING UNION INTERSECT EXCEPT CASE WHEN THEN ELSE END OVER " +
    "WITH ASC DESC EXISTS").split(" ")
);

export function isReserved(word) {
  return RESERVED.has(word.toUpperCase());
}

/** Column or table name as it must be written in SQL: quoted only when it has to be. */
export function quoteIdent(name) {
  const plain = /^[\p{L}_][\p{L}\p{N}_$]*$/u.test(name) && !isReserved(name) && !/^(true|false)$/i.test(name);
  return plain ? name : `"${name.replace(/"/g, '""')}"`;
}

export function quoteText(text) {
  return `'${String(text).replace(/'/g, "''")}'`;
}

// ---------------------------------------------------------------- tokens

const PLAIN_TOKENS = [
  ["space", /\s+|--[^\n]*/y],
  ["number", /(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?/iy],
  ["ident", /[\p{L}_][\p{L}\p{N}_$]*/uy],
  ["op", /<=|>=|<>|!=|[=<>(),.*+\-/;]/y],
];
const QUOTES = { "'": "string", '"': "quoted", "`": "quoted" };

/** Returns [{ type: ident|quoted|string|number|op|end, value, start, end }]. */
export function tokenize(sql) {
  const tokens = [];
  let i = 0;
  while (i < sql.length) {
    const start = i;
    const quote = sql[i];
    if (QUOTES[quote]) {
      let value = "";
      for (i++; ; i++) {
        if (i >= sql.length) throw new Error(`A quote (${quote}) is never closed in the SQL.`);
        if (sql[i] === quote) {
          if (sql[i + 1] !== quote) break;
          i++; // A doubled quote is one literal quote.
        }
        value += sql[i];
      }
      i++;
      tokens.push({ type: QUOTES[quote], value, start, end: i });
      continue;
    }
    let match = null;
    for (const [type, regex] of PLAIN_TOKENS) {
      regex.lastIndex = i;
      match = regex.exec(sql);
      if (!match) continue;
      i += match[0].length;
      if (type !== "space") tokens.push({ type, value: match[0], start, end: i });
      break;
    }
    if (!match) throw new Error(`Unexpected character "${sql[i]}" in the SQL.`);
  }
  tokens.push({ type: "end", value: "", start: sql.length, end: sql.length });
  return tokens;
}

// ---------------------------------------------------------------- parser

const CONDITIONS = new Set(["and", "or", "not", "cmp", "like", "in", "between", "isNull"]);
const COMPARISONS = new Set(["=", "!=", "<>", "<", ">", "<=", ">="]);

const notSupported = (what) => new Error(`${what} not supported in DataDoc's SQL.`);

export function parseSql(sql) {
  const tokens = tokenize(sql);
  let pos = 0;

  const peek = (offset = 0) => tokens[Math.min(pos + offset, tokens.length - 1)];
  const isWord = (word, offset = 0) => peek(offset).type === "ident" && peek(offset).value.toUpperCase() === word;
  const isOp = (op, offset = 0) => peek(offset).type === "op" && peek(offset).value === op;
  const takeWord = (word) => isWord(word) && Boolean(++pos);
  const takeOp = (op) => isOp(op) && Boolean(++pos);

  function unexpected(expected) {
    const token = peek();
    const found = token.type === "end" ? "The SQL ends too early" : `Unexpected "${token.value}" in the SQL`;
    const hint =
      token.type === "ident" && isReserved(token.value)
        ? ` If "${token.value}" is a column, put it in double quotes.`
        : "";
    return new Error(`${found}: expected ${expected}.${hint}`);
  }
  const expectWord = (word) => {
    if (!takeWord(word)) throw unexpected(word);
  };
  const expectOp = (op) => {
    if (!takeOp(op)) throw unexpected(`"${op}"`);
  };

  /** A name: quoted, or a plain word that isn't a keyword. Returns undefined if there is none. */
  function takeName() {
    const token = peek();
    if (token.type === "quoted" || (token.type === "ident" && !isReserved(token.value))) {
      pos++;
      return token.value;
    }
    return undefined;
  }
  function expectName(what) {
    const name = takeName();
    if (name === undefined) throw unexpected(what);
    return name;
  }
  function list(parseItem) {
    const items = [parseItem()];
    while (takeOp(",")) items.push(parseItem());
    return items;
  }

  // --- expressions
  function condition(clause) {
    const expr = parseOr();
    if (!CONDITIONS.has(expr.t)) throw new Error(`${clause} needs a condition such as a = 1, not just a value.`);
    return expr;
  }
  function value(expr) {
    if (CONDITIONS.has(expr.t)) throw notSupported("Using a condition as a value is");
    return expr;
  }
  function parseOr() {
    let left = parseAnd();
    while (isWord("OR")) left = logical("or", left, parseAnd);
    return left;
  }
  function parseAnd() {
    let left = parseNot();
    while (isWord("AND")) left = logical("and", left, parseNot);
    return left;
  }
  function logical(t, left, parseRight) {
    const word = t.toUpperCase();
    pos++;
    const right = parseRight();
    if (!CONDITIONS.has(left.t) || !CONDITIONS.has(right.t)) throw new Error(`${word} needs a condition on each side.`);
    return { t, l: left, r: right };
  }
  function parseNot() {
    if (!takeWord("NOT")) return parsePredicate();
    if (isWord("EXISTS")) throw notSupported("Subqueries are");
    const e = parseNot();
    if (!CONDITIONS.has(e.t)) throw new Error("NOT needs a condition after it.");
    return { t: "not", e };
  }
  function parsePredicate() {
    const left = parseSum();
    if (peek().type === "op" && COMPARISONS.has(peek().value)) {
      const op = tokens[pos++].value;
      const right = value(parseSum());
      if (left.t === "null" || right.t === "null") throw new Error("Use IS NULL or IS NOT NULL to test for missing values.");
      return { t: "cmp", op: op === "<>" ? "!=" : op, l: value(left), r: right };
    }
    if (takeWord("IS")) {
      const negated = takeWord("NOT");
      expectWord("NULL");
      return negate(negated, { t: "isNull", e: value(left) });
    }
    const negated = isWord("NOT") && ["LIKE", "ILIKE", "IN", "BETWEEN"].some((w) => isWord(w, 1)) && Boolean(++pos);
    if (takeWord("LIKE") || takeWord("ILIKE")) return negate(negated, { t: "like", l: value(left), r: value(parseSum()) });
    if (takeWord("IN")) {
      expectOp("(");
      if (isWord("SELECT")) throw notSupported("Subqueries are");
      const items = list(() => value(parseSum()));
      expectOp(")");
      if (items.some((item) => item.t === "null")) throw new Error("Use IS NULL instead of putting NULL in an IN list.");
      return negate(negated, { t: "in", e: value(left), list: items });
    }
    if (takeWord("BETWEEN")) {
      const lo = value(parseSum());
      expectWord("AND");
      return negate(negated, { t: "between", e: value(left), lo, hi: value(parseSum()) });
    }
    return left;
  }
  const negate = (negated, e) => (negated ? { t: "not", e } : e);

  const binary = (parseOperand, ops) => () => {
    let left = parseOperand();
    while (ops.some((op) => isOp(op))) {
      const op = tokens[pos++].value;
      left = { t: "bin", op, l: value(left), r: value(parseOperand()) };
    }
    return left;
  };
  const parseProduct = binary(parseUnary, ["*", "/"]);
  const parseSum = binary(parseProduct, ["+", "-"]);

  function parseUnary() {
    if (takeOp("+")) return value(parseUnary());
    if (!takeOp("-")) return parsePrimary();
    const e = value(parseUnary());
    return e.t === "num" ? { t: "num", v: -e.v } : { t: "neg", e };
  }
  function parsePrimary() {
    const token = peek();
    if (token.type === "number") return pos++, { t: "num", v: Number(token.value) };
    if (token.type === "string") return pos++, { t: "str", v: token.value };
    if (takeWord("NULL")) return { t: "null" };
    if (isWord("CASE")) throw notSupported("CASE is");
    if (isWord("EXISTS")) throw notSupported("Subqueries are");
    if (takeOp("(")) {
      if (isWord("SELECT")) throw notSupported("Subqueries are");
      const e = parseOr();
      expectOp(")");
      return e;
    }
    if (token.type === "ident" && !isReserved(token.value) && isOp("(", 1)) return parseCall();
    const name = expectName("a column or value");
    if (!takeOp(".")) return { t: "col", table: null, name, quoted: token.type === "quoted" };
    return { t: "col", table: name, name: expectName("a column name") };
  }
  function parseCall() {
    const name = tokens[pos].value.toUpperCase();
    pos += 2;
    let node;
    if (AGGREGATES.includes(name)) {
      const distinct = takeWord("DISTINCT");
      if (isOp("*") && (name !== "COUNT" || distinct)) throw new Error(`${name} needs a column, not *.`);
      node = { t: "agg", fn: name, distinct, arg: takeOp("*") ? null : value(parseSum()) };
    } else {
      if (!FUNCTIONS[name]) {
        const known = [...AGGREGATES, ...Object.keys(FUNCTIONS)].join(", ");
        throw new Error(`${name} is not supported in DataDoc's SQL. Available functions: ${known}.`);
      }
      const args = isOp(")") ? [] : list(() => value(parseSum()));
      const [min, max] = FUNCTIONS[name];
      if (args.length < min || args.length > max) throw new Error(`${name} takes ${min === max ? min : `${min} or ${max}`} argument(s).`);
      node = { t: "fn", name, args };
    }
    expectOp(")");
    if (isWord("OVER")) throw notSupported("Window functions are");
    return node;
  }

  // --- clauses
  function parseItem() {
    if (takeOp("*")) return { star: true, table: null };
    if (["ident", "quoted"].includes(peek().type) && isOp(".", 1) && isOp("*", 2)) {
      const table = expectName("a table name");
      pos += 2;
      return { star: true, table };
    }
    const start = peek().start;
    const expr = value(parseSum());
    const text = sql.slice(start, tokens[pos - 1].end);
    const alias = takeWord("AS") ? expectName("a name after AS") : takeName();
    return { expr, alias: alias ?? null, text };
  }
  function parseTable() {
    if (isOp("(")) throw notSupported("Subqueries are");
    const table = expectName("a table name");
    const alias = takeWord("AS") ? expectName("a name after AS") : takeName();
    return { table, alias: alias ?? null };
  }
  function parseJoin() {
    for (const kind of ["LEFT", "RIGHT", "FULL", "CROSS", "NATURAL"]) {
      if (isWord(kind)) throw notSupported(`${kind} JOIN is`);
    }
    if (isOp(",")) throw notSupported("Listing two tables in FROM is");
    if (takeWord("INNER")) expectWord("JOIN");
    else if (!takeWord("JOIN")) return null;
    const table = parseTable();
    if (isWord("USING")) throw notSupported("JOIN ... USING is");
    expectWord("ON");
    return { ...table, on: condition("ON") };
  }
  function parseCount(clause) {
    const token = peek();
    if (token.type !== "number" || !/^\d+$/.test(token.value)) throw new Error(`${clause} needs a whole number.`);
    pos++;
    return Number(token.value);
  }

  if (!takeWord("SELECT")) {
    if (isWord("WITH")) throw notSupported("WITH is");
    throw new Error("Only SELECT queries are supported.");
  }
  const query = { distinct: takeWord("DISTINCT"), items: list(parseItem) };
  expectWord("FROM");
  query.from = parseTable();
  query.join = parseJoin();
  if (query.join && ["JOIN", "INNER", "LEFT", "RIGHT", "FULL", "CROSS"].some((w) => isWord(w))) {
    throw notSupported("More than one JOIN is");
  }
  query.where = takeWord("WHERE") ? condition("WHERE") : null;
  query.groupBy = [];
  if (takeWord("GROUP")) {
    expectWord("BY");
    query.groupBy = list(() => value(parseSum()));
  }
  query.having = takeWord("HAVING") ? condition("HAVING") : null;
  query.orderBy = [];
  if (takeWord("ORDER")) {
    expectWord("BY");
    query.orderBy = list(() => {
      const expr = value(parseSum());
      const desc = takeWord("DESC");
      if (!desc) takeWord("ASC");
      return { expr, desc };
    });
  }
  query.limit = takeWord("LIMIT") ? parseCount("LIMIT") : null;
  query.offset = takeWord("OFFSET") ? parseCount("OFFSET") : null;
  for (const word of ["UNION", "INTERSECT", "EXCEPT"]) {
    if (isWord(word)) throw notSupported(`${word} is`);
  }
  while (takeOp(";"));
  if (peek().type !== "end") throw unexpected("the end of the query");
  return query;
}

// ---------------------------------------------------------------- tree helpers

/** Copies an expression, replacing any node for which visit(node) returns something. */
export function mapExpr(node, visit) {
  const replaced = visit(node);
  if (replaced) return replaced;
  const copy = { ...node };
  for (const [key, child] of Object.entries(copy)) {
    if (Array.isArray(child)) copy[key] = child.map((c) => mapExpr(c, visit));
    else if (child && typeof child === "object") copy[key] = mapExpr(child, visit);
  }
  return copy;
}

/** True if any node in the expression passes the test. */
export function someExpr(node, test) {
  let found = false;
  mapExpr(node, (n) => {
    found = found || test(n);
    return found ? n : null;
  });
  return found;
}

export function exprToSql(node) {
  const sql = exprToSql;
  const nested = (n) => (n.t === "bin" || n.t === "neg" ? `(${sql(n)})` : sql(n));
  switch (node.t) {
    case "num": return String(node.v);
    case "str": return quoteText(node.v);
    case "null": return "NULL";
    case "col": return (node.table ? `${quoteIdent(node.table)}.` : "") + (/^(true|false)$/i.test(node.name) && !node.quoted ? node.name : quoteIdent(node.name));
    case "neg": return `-${nested(node.e)}`;
    case "bin": return `${nested(node.l)} ${node.op} ${nested(node.r)}`;
    case "fn": return `${node.name}(${node.args.map(sql).join(", ")})`;
    case "agg": return `${node.fn}(${node.distinct ? "DISTINCT " : ""}${node.arg ? sql(node.arg) : "*"})`;
    case "cmp": return `${sql(node.l)} ${node.op} ${sql(node.r)}`;
    case "or": return `${sql(node.l)} OR ${sql(node.r)}`;
    case "and": return [node.l, node.r].map((n) => (n.t === "or" ? `(${sql(n)})` : sql(n))).join(" AND ");
    case "not": {
      const written = predicateToSql(node.e, "NOT ");
      return written ?? `NOT (${sql(node.e)})`;
    }
    default: return predicateToSql(node, "");
  }
}

function predicateToSql(node, not) {
  const sql = exprToSql;
  switch (node.t) {
    case "like": return `${sql(node.l)} ${not}LIKE ${sql(node.r)}`;
    case "in": return `${sql(node.e)} ${not}IN (${node.list.map(sql).join(", ")})`;
    case "between": return `${sql(node.e)} ${not}BETWEEN ${sql(node.lo)} AND ${sql(node.hi)}`;
    case "isNull": return `${sql(node.e)} IS ${not}NULL`;
    default: return null;
  }
}

/** Writes a parsed query back as SQL. */
export function toSql(q) {
  const table = (t) => quoteIdent(t.table) + (t.alias ? ` ${quoteIdent(t.alias)}` : "");
  const item = (i) => {
    if (i.star) return i.table ? `${quoteIdent(i.table)}.*` : "*";
    return exprToSql(i.expr) + (i.alias ? ` AS ${quoteIdent(i.alias)}` : "");
  };
  return [
    `SELECT ${q.distinct ? "DISTINCT " : ""}${q.items.map(item).join(", ")} FROM ${table(q.from)}`,
    q.join && `INNER JOIN ${table(q.join)} ON ${exprToSql(q.join.on)}`,
    q.where && `WHERE ${exprToSql(q.where)}`,
    q.groupBy.length && `GROUP BY ${q.groupBy.map(exprToSql).join(", ")}`,
    q.having && `HAVING ${exprToSql(q.having)}`,
    q.orderBy.length && `ORDER BY ${q.orderBy.map((o) => exprToSql(o.expr) + (o.desc ? " DESC" : "")).join(", ")}`,
    q.limit !== null && `LIMIT ${q.limit}`,
    q.offset !== null && `OFFSET ${q.offset}`,
  ].filter(Boolean).join(" ");
}
