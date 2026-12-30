/**
 * How DataDoc reads a CSV cell. Every cell arrives as text, so the SQL engine, the quality checks,
 * the column profile and the join suggestions all share these rules and can't disagree.
 */

/** Empty cells and the word "null" count as missing. */
export function isMissing(v) {
  if (v === null || v === undefined) return true;
  if (typeof v !== "string") return false;
  const s = v.trim();
  return s === "" || s.toLowerCase() === "null";
}

const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

/** A number, or null. Very long digit strings (card numbers, long IDs) stay text: JS would round them. */
export function toNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!NUMBER.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || (/^[+-]?\d+$/.test(s) && !Number.isSafeInteger(n))) return null;
  return n;
}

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

/**
 * What a value is compared by: { kind: 0 number | 1 date | 2 text, value }, or null if missing.
 * Text ignores case, as the engine always has.
 */
export function comparable(v) {
  if (isMissing(v)) return null;
  const n = toNumber(v);
  if (n !== null) return { kind: 0, value: n };
  const d = toDate(v);
  if (d !== null) return { kind: 1, value: d };
  return { kind: 2, value: String(v).toLowerCase() };
}

/** Two values are equal (SQL "=" and JOIN) when these match. Null for a missing value. */
export function equalityKey(v) {
  const c = comparable(v);
  return c && `${c.kind}:${c.value}`;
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
