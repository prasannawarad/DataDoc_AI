/** What the Ask page knows about the text in its box before it runs, and about SQL that didn't. Pure functions. */
import { looksLikeSql } from "./queryEntry.js";
import { AGGREGATES, FUNCTIONS, quoteIdent } from "./sqlParser.js";

const ALMOST_SQL = /^\s*(select\b|with\s+\w+\s+as\s*\(|insert\s+into\b|update\s+\S+\s+set\b|delete\s+from\b|(create|drop|alter)\s+table\b)/i;

/**
 * Where "Run" will send this text. It uses the same test as useQueryEngine, so the page can't promise something else.
 * @returns {"empty" | "sql" | "almost" | "question"} almost: written like SQL, but it would go to the AI as a question
 */
export function boxMode(text, tableNames) {
  if (!text.trim()) return "empty";
  if (looksLikeSql(text, tableNames)) return "sql";
  return ALMOST_SQL.test(text) ? "almost" : "question";
}

const SHOWN_COLUMNS = 12;
const plain = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Letters to change, add or remove to turn a into b. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** The column someone most likely meant, or undefined. */
export function closestColumn(name, columns) {
  const wanted = plain(name);
  if (!wanted) return undefined;
  const scored = columns.map((column) => {
    const have = plain(column);
    const isPart = Math.min(have.length, wanted.length) >= 4 && (have.includes(wanted) || wanted.includes(have));
    return { column, score: have === wanted ? 0 : isPart ? 1 : distance(wanted.slice(0, 60), have.slice(0, 60)) };
  });
  const best = scored.sort((a, b) => a.score - b.score)[0];
  return best && best.score <= Math.floor(wanted.length / 3) ? best.column : undefined;
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The SQL with one column name replaced. Text in single quotes stays as it is. */
function replaceColumn(sql, from, to) {
  const name = new RegExp(`'(?:[^']|'')*'|"${escaped(from)}"|(?<![\\p{L}\\p{N}_"])${escaped(from)}(?![\\p{L}\\p{N}_"])`, "giu");
  return sql.replace(name, (found) => (found.startsWith("'") ? found : quoteIdent(to)));
}

/**
 * An engine error with a way to fix it.
 * @returns {{ problem, hint, fix?: { label, sql } }}
 */
export function sqlHelp(message, sql, columns) {
  const problem = message.replace(/ Available: .*$/s, "");
  const unknown = /^Unknown column "(.*?)"\./.exec(message)?.[1];
  if (unknown !== undefined) {
    const meant = closestColumn(unknown, columns);
    if (meant) return { problem, hint: `Did you mean ${meant}?`, fix: { label: `Change it to ${meant}`, sql: replaceColumn(sql, unknown, meant) } };
    const more = columns.length - SHOWN_COLUMNS;
    return { problem, hint: `The columns are ${columns.slice(0, SHOWN_COLUMNS).map(quoteIdent).join(", ")}${more > 0 ? ` and ${more} more, listed under Data` : ""}.` };
  }
  if (/^Unknown table/.test(message)) return { problem: message, hint: "The open file is always called data. A second file keeps its own name." };
  if (/must be in GROUP BY/.test(message)) return { problem, hint: "Add it after GROUP BY, or put it inside MAX( ) to show one value per group." };
  if (/not supported/.test(message)) {
    return { problem, hint: `What works: SELECT, INNER JOIN, WHERE, GROUP BY, HAVING, ORDER BY and LIMIT, with ${[...AGGREGATES, ...Object.keys(FUNCTIONS)].join(", ")}.` };
  }
  if (/^(Unexpected|The SQL ends)/.test(message)) {
    return { problem, hint: "The order is SELECT columns FROM data WHERE condition GROUP BY column ORDER BY column LIMIT 10. Names with spaces go in double quotes, text in single quotes." };
  }
  return { problem, hint: "" };
}
