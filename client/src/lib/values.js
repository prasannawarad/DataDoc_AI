/**
 * How DataDoc reads a CSV cell. Every cell arrives as text, so the SQL engine, the quality checks,
 * the column profile and the join suggestions all share these rules and can't disagree.
 */

/** The share of a column's values that must fit, so a few bad ones don't hide what it holds. */
export const MOST = 0.7;

/** Empty cells and the word "null" count as missing. */
export function isMissing(v) {
  if (v === null || v === undefined) return true;
  if (typeof v !== "string") return false;
  const s = v.trim();
  return s === "" || s.toLowerCase() === "null";
}

const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;
const MONEY = /^(\()?([+-])?\s?[$€£₹]\s?([+-])?(\d+)(\.\d+)?(\))?$/; // "$1200.50", "-$4", "$-4", "($1000)"

/** A number, or null. A comma is never part of one: numberStyle.js decides what commas mean, for a whole column. Very long digit strings (card numbers, long IDs) stay text: JS would round them. */
export function toNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (NUMBER.test(s)) return readNumber(s, /^[+-]?\d+$/.test(s));
  const m = MONEY.exec(s);
  if (!m) return null;
  const [, open, sign, innerSign, whole, decimals = "", close] = m;
  if (Boolean(open) !== Boolean(close) || (sign && innerSign)) return null;
  const isNegative = open || sign === "-" || innerSign === "-";
  return readNumber((isNegative ? "-" : "") + whole + decimals, !decimals);
}

function readNumber(text, isWhole) {
  const n = Number(text);
  return Number.isFinite(n) && (!isWhole || Number.isSafeInteger(n)) ? n : null;
}

/** The currency sign in a cell, or null. */
export const currencyOf = (v) => /[$€£₹]/.exec(v)?.[0] ?? null;

/** Codes such as "007" and ZIP "02139". They sort as numbers but aren't equal to "7" or "2139". */
export const hasLeadingZero = (v) => typeof v === "string" && /^\s*0\d+\s*$/.test(v);

/** What makes equal numbers different values: "007" isn't "7", and "$5" isn't "€5". */
const marker = (v) => (hasLeadingZero(v) ? v.trim() : (typeof v === "string" && currencyOf(v)) || "");

/** Hides binary rounding noise such as 0.1 + 0.2 = 0.30000000000000004. Whole numbers stay exact. */
export const tidy = (n) => (Number.isInteger(n) ? n : Number(n.toPrecision(15)));

const ID_WORDS = new Set("id ids key code sku uuid guid zip postcode phone tel isbn ean upc ssn iban".split(" "));

export const nameWords = (name) => name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** True for names like "ID", "customerId", "Postal Code", "ZIP". */
export const isIdName = (name) => ID_WORDS.has(nameWords(name).at(-1)) || /^(zip|postal)/i.test(name);
const DATE_WORDS = new Set("date dates datetime timestamp day dob birthday birthdate datum fecha".split(" "));
const isDateName = (name) => nameWords(name).some((w) => DATE_WORDS.has(w));

const MONEY_NAME = /(^|[_\s-])(price|cost|amount|revenue|sales|salary|income|profit|fee|tax|budget|spend|payment|usd|eur|gbp|inr)([_\s-]|$)/i;
export const isMoneyName = (name) => MONEY_NAME.test(name);

export const isYearName = (name) => nameWords(name).at(-1) === "year";

/** A number for the screen. IDs and years get no thousands separators, and tiny values aren't cut to 0. */
export function formatNumber(n, column = "") {
  const size = Math.abs(n);
  if (n !== 0 && (size < 1e-6 || size >= 1e15)) return String(tidy(n));
  const digits = size >= 1 ? { maximumFractionDigits: 4 } : { maximumSignificantDigits: 6 };
  return n.toLocaleString("en-US", { ...digits, useGrouping: !isIdName(column) && !isYearName(column) });
}

/** The same for big figures and chart labels: two decimals are enough there. */
export const formatShort = (n, column = "") => formatNumber(Math.abs(n) >= 1 ? Math.round(n * 100) / 100 : n, column);

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const TIME = "(?:[T ,]+(\\d{1,2}):(\\d{2})(?::(\\d{2})(?:\\.\\d+)?)?\\s*(AM|PM)?\\s*(Z|[+-]\\d{2}:?\\d{2})?)?";
const pattern = (date) => new RegExp(`^${date}${TIME}$`, "i");

// Each entry: the pattern, and which captured groups hold year, month and day.
const DATE_FORMATS = [
  [pattern("(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})"), (m) => [m[1], m[2], m[3]]], // 2024-01-31
  [pattern("(\\d{1,2})/(\\d{1,2})/(\\d{4}|\\d{2})"), (m) => [m[3], m[1], m[2]]], // 1/31/2024 (US order)
  [pattern(`${MONTH} (\\d{1,2}),? (\\d{4})`), (m) => [m[3], m[1], m[2]]], // Jan 31, 2024
  [pattern(`(\\d{1,2})[ -]${MONTH}[ -](\\d{4})`), (m) => [m[3], m[2], m[1]]], // 31 Jan 2024
];
const YEAR_MONTH = /^(\d{4})-(\d{2})$/; // 2024-01

/** Milliseconds (UTC) for the date formats above, or null. Strict: Date.parse would accept "Item 1". */
export function toDate(v) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s.length < 6 || !/\d/.test(s)) return null;

  const ym = s.match(YEAR_MONTH);
  if (ym) return utc(ym[1], ym[2], 1);

  for (const [regex, pick] of DATE_FORMATS) {
    const m = s.match(regex);
    if (!m) continue;
    const day = utc(...pick(m));
    if (day === null) return null;
    const [h, min, sec, half, zone] = m.slice(-5);
    if (h === undefined) return day;
    let hours = Number(h);
    if (half) hours = (hours % 12) + (half.toUpperCase() === "PM" ? 12 : 0);
    if (hours > 23 || Number(min) > 59 || Number(sec || 0) > 59) return null;
    return day + ((hours * 60 + Number(min)) * 60 + Number(sec || 0)) * 1000 - zoneOffset(zone);
  }
  return null;
}

function utc(year, month, day) {
  let y = Number(year);
  if (String(year).length === 2) y += y >= 70 ? 1900 : 2000;
  if (y < 100) return null; // Date.UTC would turn year 24 into 1924.
  const m = /^\d+$/.test(month) ? Number(month) - 1 : MONTHS.indexOf(month.slice(0, 3).toLowerCase());
  const date = new Date(Date.UTC(y, m, Number(day)));
  // Date.UTC rolls Feb 31 over to March, so check nothing moved.
  return date.getUTCMonth() === m && date.getUTCDate() === Number(day) ? date.getTime() : null;
}

function zoneOffset(zone) {
  if (!zone || zone.toUpperCase() === "Z") return 0;
  const minutes = Number(zone.slice(1, 3)) * 60 + Number(zone.slice(-2));
  return (zone[0] === "-" ? -minutes : minutes) * 60_000;
}

const SPLIT_DATE = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?=$|[T ,])/;

/** The cells findDateOrder() looks at: 31/12/2024, 12.31.24 and the like. */
export const isSplitDate = (v) => SPLIT_DATE.test(String(v).trim());

/**
 * Whether a column writes 31/12/2024 or 12/31/2024. One cell can't tell, so this looks at them all.
 * Returns null unless most cells look like that; otherwise one of
 *   { order: "day" | "month", isGuess }   isGuess: every cell fits both orders
 *   { conflict: [a, b], count }           a can only be day first, b only month first
 *   { unclear: example, couldBe }         not enough to call the column dates
 */
export function findDateOrder(values, column = "") {
  const parts = values.map((v) => SPLIT_DATE.exec(String(v).trim())).filter(Boolean);
  if (!parts.length || parts.length <= values.length * MOST) return null;
  const dotted = parts.find((m) => m[2] !== "/");
  if (dotted) {
    // Versions (1.1.10) and part codes (10-1-20) look like this too, so every one must be a real date.
    const isDate = (m) => (m[4].length === 2 || (m[4] >= 1800 && m[4] < 2200)) && (toIsoDate(m.input, "day") ?? toIsoDate(m.input, "month"));
    if (!parts.every(isDate)) return null;
    const hasShortYear = parts.some((m) => m[2] !== "/" && m[4].length === 2);
    if (hasShortYear && !(isDateName(column) && parts.length === values.length)) return { unclear: dotted.input, couldBe: "a date or a code" };
  }
  const dayFirst = parts.find((m) => m[1] > 12 && m[3] <= 12);
  const monthFirst = parts.find((m) => m[3] > 12 && m[1] <= 12);
  if (dayFirst && monthFirst) return { conflict: [dayFirst.input, monthFirst.input], count: parts.length };
  if (dayFirst || monthFirst) return { order: dayFirst ? "day" : "month", isGuess: false };
  return dotted ? { unclear: dotted.input, couldBe: "day first or month first" } : { order: "month", isGuess: true };
}

/** Rewrites a day-first, dotted or dashed date as 2024-12-31, keeping any time. Null if it isn't one. */
export function toIsoDate(v, order) {
  const s = String(v).trim();
  const m = SPLIT_DATE.exec(s);
  if (!m) return null;
  const [day, month] = order === "day" ? [m[1], m[3]] : [m[3], m[1]];
  const ms = utc(m[4], month, day);
  return ms === null ? null : new Date(ms).toISOString().slice(0, 10) + s.slice(m[0].length);
}

/**
 * What a value is compared by: { kind: 0 number | 1 date | 2 text, value }, or null if missing.
 * Text ignores case, as the engine always has.
 */
export function comparable(v) {
  if (isMissing(v)) return null;
  const n = toNumber(v);
  if (n !== null) return { kind: 0, value: typeof v === "number" ? tidy(n) : n };
  const d = toDate(v);
  if (d !== null) return { kind: 1, value: d };
  return { kind: 2, value: String(v).toLowerCase() };
}

/** Two values are equal (SQL "=" and JOIN) when these match. Null for a missing value. */
export function equalityKey(v) {
  const c = comparable(v);
  if (!c) return null;
  const mark = c.kind === 0 && marker(v);
  return `${c.kind}:${c.value}${mark ? ` ${mark}` : ""}`;
}

const collator = new Intl.Collator("en");

/** Sort order: numbers, dates, text, then missing values last. Takes results of comparable(). */
export function compareForSort(a, b) {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  if (a.kind !== b.kind) return a.kind - b.kind;
  return a.kind === 2 ? collator.compare(a.value, b.value) : a.value - b.value;
}

/** Identifies a list of cells exactly, with every form of "missing" treated as the same. */
export function rowKey(values) {
  return JSON.stringify(values.map((v) => (isMissing(v) ? null : String(v))));
}

/** Text for the screen. Spaces at either end show as "␣", since "East" and "East " are different values. */
export function showValue(v) {
  return String(v).replace(/^\s+|\s+$/g, (spaces) => "␣".repeat(spaces.length));
}

/** The file's column a result column comes from (see executeQuery()), or its own name. A column can be called "constructor". */
export const sourceOf = (sourceColumns, column) => (Object.hasOwn(sourceColumns, column) ? sourceColumns[column] : column);
