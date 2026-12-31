/**
 * "1,125" is 1125 in New York and 1.125 in Berlin. One cell can't tell which, so this looks at the whole
 * column, then at the file's other columns. If neither settles it, the text stays as it is and a note says so.
 */
import { isMissing, isMoneyName, MOST, toNumber } from "./values.js";

const SIGN = "\\(?[+-]?\\s?[$€£₹]?\\s?[+-]?";
const GROUPED = new RegExp(`^${SIGN}[1-9]\\d{0,2}(,\\d{2,3})*,\\d{3}(\\.\\d+)?\\)?$`); // 1,234.50 and Indian 1,00,000
const WITH_DECIMAL_COMMA = new RegExp(`^${SIGN}([1-9]\\d{0,2}(\\.\\d{3})+|\\d+)(,\\d+)?\\)?$`); // 1.234,50

const numeric = (text) => (toNumber(text) === null ? null : text);
/** Each returns the cell as toNumber() reads it, "1234.50", or null if the cell isn't written that way. */
const READ = {
  point: (v) => (v.includes(",") ? (GROUPED.test(v.trim()) ? numeric(v.replace(/,/g, "")) : null) : numeric(v)),
  comma: (v) => (WITH_DECIMAL_COMMA.test(v.trim()) ? numeric(v.replace(/\./g, "").replace(",", ".")) : null),
};

const LIST_OF_CODES = /^\d{3}(,\d{3})+$/; // "101,201": every part has three digits.

/** Rewrites number columns in place as 1234.5, and adds a note for each. */
export function readNumberStyles(rows, columns, delimiter, notes) {
  const found = columns.map((column) => ({ column, ...fittingStyles(rows, column) })).filter((c) => c.marked);
  const shownBy = (style, other) => found.some((c) => c[style] && !c[other]);
  const [hasPoint, hasComma] = [shownBy("point", "comma"), shownBy("comma", "point")];
  let fileStyle = null;
  if (hasPoint !== hasComma) fileStyle = hasPoint ? "point" : "comma";
  else if (!hasPoint && delimiter === ",") fileStyle = "point";

  for (const { column, point, comma, commas, marked } of found) {
    if (!point && !comma) continue;
    const isClear = point !== comma;
    const style = isClear ? (point ? "point" : "comma") : fileStyle;
    const name = `"${column}"`;
    const keep = (why) => notes.push(`${name}: "${commas[0]}" could be ${why}, so it is kept as text.`);

    if (delimiter === "," && style !== "point") {
      // Nobody writes decimal commas in a comma-separated file without quotes, so these could be lists.
      if (commas.length) keep("a number with a decimal comma or a list");
    } else if (style === "point") {
      if (!commas.length) continue;
      if (commas.every((v) => LIST_OF_CODES.test(v.trim())) && !isMoneyName(column)) keep("one number or a list");
      else convert(column, "point", commas[0], isClear || delimiter === "," ? "" : ", as in the other columns");
    } else if (style === "comma") {
      convert(column, "comma", marked, isClear ? "" : ", as in the other columns");
    } else if (commas.length) {
      keep(`${READ.comma(commas[0])} or ${READ.point(commas[0])}`);
    } else {
      notes.push(`${name}: "${marked}" is read as ${toNumber(marked)}, not ${toNumber(READ.comma(marked))}. The file doesn't show which is meant.`);
    }
  }

  function convert(column, style, example, because) {
    for (const row of rows) {
      if (!isMissing(row[column])) row[column] = READ[style](row[column]) ?? row[column];
    }
    const what = style === "point" ? "thousands separators are removed" : "decimal commas are shown as points";
    notes.push(`"${column}": ${what}, so "${example}" is ${READ[style](example).trim()}${because}.`);
  }
}

/** Which styles a column could be written in. marked is its first number with a comma or point; commas are all with a comma. */
function fittingStyles(rows, column) {
  const values = rows.map((r) => r[column]).filter((v) => !isMissing(v));
  const separated = values.filter((v) => /\d[.,]\d/.test(v));
  if (!separated.length) return {};
  const commas = separated.filter((v) => v.includes(","));
  const fits = (read, mustFit) => mustFit.every((v) => read(v) !== null) && values.filter((v) => read(v) !== null).length > values.length * MOST;
  return { marked: commas[0] ?? separated[0], commas, point: fits(READ.point, commas), comma: fits(READ.comma, separated) };
}
