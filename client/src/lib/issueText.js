/**
 * The words people read about a problem. dataQuality.js keeps the technical description, which also goes into
 * the report and to the AI; this turns the same issue into a plain title and reason. Pure functions.
 */
import { SEVERITY_POINTS } from "./dataQuality.js";
import { showValue, toNumber } from "./values.js";

export const SEVERITIES = ["high", "medium", "low", "info"]; // "info" is good to know: no problem, and no points.
export const SEVERITY_LABELS = { high: "High", medium: "Medium", low: "Low", info: "Good to know" };

const MAX_EXAMPLE = 40;
const MAX_NAME = 48; // A column name in a sentence. The technical line has all of it.

/** "1 row", "1,204 rows" */
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const quote = (v) => {
  const text = showValue(v);
  return `“${text.length > MAX_EXAMPLE ? `${text.slice(0, MAX_EXAMPLE)}…` : text}”`;
};
const list = (values) => values.map(quote).join(" and ");
const share = (pct) => (pct > 0 ? `${pct}%` : "Less than 0.1%");
const NOT_CHANGED = "Your file isn't changed.";

/**
 * Each kind returns
 *   title        needs nothing but the issue, so any list can show it
 *   reason       why it matters. Better with facts from issueFacts(), but true without them
 *   mark, says   the shape drawn on a cell (see ink.js), and what a screen reader hears there
 *   view         the name of the first view: "The rows", or "The values" where the query counts values
 *   rowsNote     what else is among the rows shown, if anything
 *   sqlNote      how the first view differs from the bare result of its query, if it does
 *   fix, fixNote the name of the cleaned view and what it leaves out. Missing when there is no safe query
 */
const KINDS = {
  missing: ({ column, affectedRows: n, pct, rule }, { isNumber }) => ({
    title: pct >= 100 ? `Every row is blank in ${column}` : `${count(n, "blank cell")} in ${column}`,
    reason: pct >= 100
      ? "There is nothing in this column, so you may not need it."
      : `${share(pct)} of rows have no value here. ${isNumber ? `Totals and averages of ${column} skip them.` : `Count by ${column} and they end up in a group with no name.`}`,
    mark: "box",
    says: "blank",
    rowsNote: rule && "Rows that end early are blank here too. They are a problem of their own, so they have no mark here.",
    fix: n === 1 ? "Without it" : "Without them",
    fixNote: `The rows where ${column} is blank are left out.`,
  }),
  duplicates: ({ affectedRows: n }) => ({
    title: n === 1 ? "1 row repeats another row" : `${count(n, "row")} repeat another row`,
    reason: "Every cell is the same, so totals and counts would include them again.",
    view: "The repeats",
    rowsNote: "Each repeat is shown under the row it copies.",
    sqlNote: "The query lists each repeated row once, with a count. The table above shows every copy.",
    mark: "strike",
    says: "repeats an earlier row",
    fix: "Repeats removed",
    fixNote: "Each repeated row is kept once.",
  }),
  type_mismatch: ({ column, affectedRows: n }, { examples = [] }) => ({
    title: n === 1 ? `1 value in ${column} isn't a number` : `${count(n, "value")} in ${column} aren't numbers`,
    reason: `The rest of the column is numbers. ${examples.length ? list(examples) : "These"} can't be added up, so totals and averages skip ${n === 1 ? "it" : "them"}.`,
    mark: "wavy",
    says: "not a number",
    view: "The values",
    fix: n === 1 ? "Without it" : "Without them",
    fixNote: `The rows with text in ${column} are left out.`,
  }),
  leading_zero: ({ column, affectedRows: n }, { examples = [] }) => ({
    title: `${count(n, "number")} in ${column} ${n === 1 ? "starts" : "start"} with a zero`,
    reason: `${examples.length ? `${list(examples)}: it` : "It"} may be a typo, or a code among the numbers.`,
    mark: "under",
    says: "starts with a zero",
  }),
  mixed_date_order: ({ column }, { examples = [] }) => ({
    title: `Dates in ${column} are written two ways`,
    reason: `${examples.length === 2 ? `${quote(examples[0])} can only be day first, and ${quote(examples[1])} only month first. ` : ""}03/04/2024 could be either, so the dates are left as written and treated as text.`,
    mark: "wavy",
    says: "the date order is unclear",
    view: "The values",
  }),
  outlier: ({ column, affectedRows: n, rule }, { examples = [], typical }) => ({
    title: rule?.side === "high" || rule?.side === "low"
      ? `${count(n, "value")} in ${column} ${n === 1 ? "looks" : "look"} far too ${rule.side}`
      : `${count(n, "value")} in ${column} ${n === 1 ? "is" : "are"} far from the rest`,
    reason: `${examples.length && typical !== undefined ? `${examples.map(showValue).join(" and ")} ${examples.length === 1 ? "stands" : "stand"} out: a typical value is ${showValue(typical)}. ` : ""}${n === 1 ? "This could be a typo or a real one-off. Check before you leave it out." : "These could be typos or real one-offs. Check before you leave them out."}`,
    mark: "circle",
    says: "far from the rest",
    fix: n === 1 ? "Without it" : "Without them",
    fixNote: "The values far from the rest are left out. Check them first: an unusual value can be right.",
  }),
  inconsistent_categories: ({ column, rule }) => ({
    title: `Same ${column}, different spelling`,
    reason: `${rule ? list(rule.example) : "Two spellings of one name"} count as different groups. Capitals and spaces at either end${rule?.example.some((v) => showValue(v) !== v) ? " (shown as ␣)" : ""} are enough to split them.`,
    mark: "caps",
    says: "spelled differently from most",
    view: "The values",
    fix: "Spellings joined",
    fixNote: "The same count once capitals and spaces are ignored.",
  }),
  high_cardinality: ({ column }, { distinct }) => ({
    title: `Nearly every value in ${column} is different`,
    reason: `${distinct ? `It holds ${count(distinct, "different value")}, so grouping` : "Grouping"} by it gives almost one group per row. That is normal for names and notes, and takes nothing off the grade.`,
    mark: "under",
    says: "nearly always different",
    view: "The count",
    fix: "Most repeated",
    fixNote: "The values that repeat most.",
  }),
  extra_cells: ({ affectedRows: n }) => ({
    title: `${count(n, "row")} ${n === 1 ? "has" : "have"} more cells than the header`,
    reason: "Often a value with a separator in it, such as Smith, John, that should be in quotes. The extra cells are kept in new columns at the end.",
    mark: "circle",
    says: "more cells than the header",
  }),
  short_rows: ({ affectedRows: n }) => ({
    title: `${count(n, "row")} ${n === 1 ? "has" : "have"} fewer cells than the header`,
    reason: "The cells missing at the end are left blank. This list has every row with a blank last column. The marked ones ended early.",
    mark: "box",
    says: "the row ends early",
  }),
};

const FIXABLE_ROWS = new Set(["missing", "duplicates", "type_mismatch", "outlier"]);

/** The rows the cleaned result keeps, or null where it is a count of values. */
export const rowsLeft = ({ issue, affectedRows, rule }, rowCount) =>
  FIXABLE_ROWS.has(issue) ? rowCount - affectedRows - (rule?.endedEarly?.length ?? 0) : null;

/**
 * @param issue  from runQualityChecks()
 * @param facts  from issueFacts(), for a more exact reason. Optional
 * @returns {{ title, reason, technical, mark, says, view, rowsNote?, sqlNote?, fix?, fixNote? }}
 */
export function plainIssue(issue, facts = {}) {
  const column = issue.column.length > MAX_NAME ? `${issue.column.slice(0, MAX_NAME).trim()}…` : issue.column;
  const words = KINDS[issue.issue]?.({ ...issue, column }, facts) ?? { title: issue.description, reason: "", mark: "circle", says: "a problem" };
  return {
    view: "The rows",
    ...words,
    ...(words.fixNote && { fixNote: `${words.fixNote} ${NOT_CHANGED}` }),
    technical: issue.description,
  };
}

/** "Medium, 12 of 204 rows", or "Medium, affects the whole column" where no single row is at fault. */
export function issueSize({ issue, severity, affectedRows }, rowCount) {
  if (severity === "info") return `${SEVERITY_LABELS.info}, no points off`;
  return `${SEVERITY_LABELS[severity]}, ${issue === "inconsistent_categories" ? "affects the whole column" : `${affectedRows.toLocaleString("en-US")} of ${count(rowCount, "row")}`}`;
}

/** How the grade is counted, for this file: "100, less 5 medium problems × 7 and 2 low × 3 = 59." */
export function gradeLine(summary) {
  const parts = SEVERITIES.filter((s) => summary[s] && SEVERITY_POINTS[s]).map((s, i) =>
    `${summary[s]} ${s}${i ? "" : ` problem${summary[s] === 1 ? "" : "s"}`} × ${SEVERITY_POINTS[s]}`);
  if (!parts.length) return "The grade starts at 100, and nothing was taken off.";
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `100, less ${joined} = ${summary.score}${summary.score === 0 ? ", the lowest there is" : ""}.`;
}

/** The cell in the middle once a column's numbers are sorted: a typical value that outliers can't shift. */
export function middleValue(cells) {
  const numbers = cells.map((v) => [toNumber(v), v]).filter(([n]) => n !== null).sort((a, b) => a[0] - b[0]);
  return numbers[Math.floor((numbers.length - 1) / 2)]?.[1];
}
