/** Questions with ready-made SQL for any file, for the Ask page. Rules only, no AI. */
import { quoteIdent } from "./sqlParser.js";

const MAX_NAME = 32;
const short = (name) => (name.length > MAX_NAME ? `${name.slice(0, MAX_NAME).trim()}…` : name);

/** @returns {Array<{ id, question, sql, explanation }>} up to five, for runSql(sql, { question, explanation }) */
export function getStarters(columnProfile) {
  const groups = columnProfile.filter((p) => p.role === "categorical" && p.distinctCount > 1);
  const numbers = columnProfile.filter((p) => p.type === "number" && (p.role === "currency" || p.role === "measure"));
  const group = groups[0];
  const number = numbers.find((p) => p.role === "currency") ?? numbers[0];
  const date = columnProfile.find((p) => p.role === "date");
  const g = group && quoteIdent(group.column);
  const n = number && quoteIdent(number.column);
  const d = date && quoteIdent(date.column);
  return [
    group && {
      id: "groups",
      question: `How many rows does each ${short(group.column)} have?`,
      explanation: "Counts the rows of every value, the most common first.",
      sql: `SELECT ${g}, COUNT(*) AS row_count FROM data GROUP BY ${g} ORDER BY row_count DESC`,
    },
    number && {
      id: "range",
      question: `What is the average ${short(number.column)}?`,
      explanation: "With the lowest and the highest. Blank cells and text are skipped.",
      sql: `SELECT AVG(${n}) AS average, MIN(${n}) AS lowest, MAX(${n}) AS highest FROM data`,
    },
    group && number && {
      id: "by-group",
      question: `Which ${short(group.column)} has the highest average ${short(number.column)}?`,
      explanation: "An average can hide one very large value, so check Problems for values far from the rest.",
      sql: `SELECT ${g}, AVG(${n}) AS average FROM data GROUP BY ${g} ORDER BY average DESC`,
    },
    date && {
      id: "by-month",
      question: number ? `How does ${short(number.column)} change month by month?` : "How many rows are there each month?",
      explanation: number ? `Adds up ${short(number.column)} for each month.` : "Counts the rows of each month.",
      sql: `SELECT DATE_TRUNC('month', ${d}) AS month, ${number ? `SUM(${n}) AS total` : "COUNT(*) AS row_count"} FROM data WHERE ${d} IS NOT NULL GROUP BY DATE_TRUNC('month', ${d}) ORDER BY month`,
    },
    number && {
      id: "highest",
      question: `What are the 10 highest values of ${short(number.column)}?`,
      explanation: "The rows they are in, with every column.",
      sql: `SELECT * FROM data ORDER BY ${n} DESC LIMIT 10`,
    },
    { id: "first", question: "What do the first 10 rows look like?", explanation: "The rows as they are in the file.", sql: "SELECT * FROM data LIMIT 10" },
    { id: "count", question: "How many rows are there?", explanation: "", sql: "SELECT COUNT(*) AS row_count FROM data" },
  ].filter(Boolean).slice(0, 5);
}
