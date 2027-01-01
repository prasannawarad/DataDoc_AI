import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatNumber, isIdName, isMissing, showValue, sourceOf, toNumber } from "../../lib/values.js";
import { Ink, Marked, useSize } from "./Ink.jsx";

const MAX_CELL = 200; // Longer text is cut on screen.
const MAX_TITLE = 1000;
const MAX_DRAWN = 60; // Past this many marks the cells are only tinted: thousands of shapes say less, and cost more.
const DRAW_WITHIN = 0.7; // Seconds until the last mark starts.

/** The file's own text. Only numbers the engine worked out are formatted. */
const cellText = (value, column) => (typeof value === "number" ? formatNumber(value, column) : showValue(value));

/** Columns to align right: mostly numbers in the rows shown, and not IDs. */
function numberColumns(columns, rows) {
  return new Set(
    columns.filter((c) => {
      if (isIdName(c)) return false;
      const values = rows.map((r) => r[c]).filter((v) => !isMissing(v));
      return values.length > 0 && values.filter((v) => toNumber(v) !== null).length > values.length / 2;
    })
  );
}

function Mark({ mark, seed, draw, onMark, blank, children }) {
  const className = `mk ${blank ? "mk--blank" : ""} ${onMark ? "mk--button" : ""}`;
  const button = onMark && { as: "button", type: "button", title: mark.says, onClick: () => onMark(mark) };
  const content = (
    <>
      <span className="cut" aria-hidden={blank || undefined}>{children}</span>
      <span className="sr">{blank ? mark.says : `, ${mark.says}`}</span>
    </>
  );
  if (mark.drawn) {
    return (
      <Marked {...button} mark={mark.type} seed={seed} draw={draw} delay={mark.delay} className={className}>
        {content}
      </Marked>
    );
  }
  const { as: Tag = "span", ...props } = button || {};
  return <Tag className={className} {...props}>{content}</Tag>;
}

/**
 * A sheet: a real table that scrolls sideways inside itself, with file row numbers pinned at the left.
 *
 * columns, rows      as in a query result: rows are objects keyed by column
 * label              what a screen reader calls the table
 * numbers            a number or short text per row, pinned at the left. Leave out for results that aren't file rows
 * numbersLabel       the heading over them, "row" by default
 * marks              [{ row, column, type, says, issueId }] from marksFor() or viewIssue(). column null strikes the whole row
 * onMark(mark)       makes every mark a button
 * sourceColumns      see executeQuery()
 * focusColumn        scrolled into view
 * total              rows there are in all, when `rows` is only the first part
 * firstRows          show this many until "Show more" is pressed
 * blankText          shown in cells without a value, such as "(blank)". Empty cells stay empty without it
 * tone               "answer" for a result (blue rule on top)
 * draw               animate the marks
 */
export function MarkedTable({ columns, rows, label, numbers, numbersLabel = "row", marks = [], onMark, sourceColumns = {}, focusColumn, total = rows.length, firstRows = Infinity, blankText = "", tone, draw = true }) {
  const [showAll, setShowAll] = useState(false);
  const scrollRef = useRef(null);
  const tableRef = useRef(null);
  const headRef = useRef(null);
  const tableSize = useSize(tableRef);
  const shown = showAll ? rows : rows.slice(0, firstRows);

  const isNumeric = useMemo(() => numberColumns(columns, rows), [columns, rows]);
  const { cells, lines } = useMemo(() => {
    const cells = new Map(); // "row|column" -> mark
    const lines = new Map(); // row -> mark
    let drawn = 0;
    for (const mark of marks) {
      const [map, key] = mark.column === null ? [lines, mark.row] : [cells, `${mark.row}|${mark.column}`];
      if (map.has(key)) continue; // The first is the most important.
      map.set(key, { ...mark, drawn: drawn < MAX_DRAWN, delay: Math.min(drawn * 0.05, DRAW_WITHIN) });
      drawn++;
    }
    return { cells, lines };
  }, [marks]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    const head = [...box.querySelectorAll("th[data-column]")].find((th) => th.dataset.column === focusColumn);
    if (!head) return;
    const pinned = headRef.current?.offsetWidth ?? 0;
    const isVisible = head.offsetLeft >= box.scrollLeft + pinned && head.offsetLeft + head.offsetWidth <= box.scrollLeft + box.clientWidth;
    if (!isVisible) box.scrollLeft = head.offsetLeft - pinned - Math.min(90, box.clientWidth / 4);
  }, [focusColumn, columns, rows]);

  const lineWidth = (tableSize?.width ?? 0) - (headRef.current?.offsetWidth ?? 0);

  return (
    <div className={`sheet ${tone === "answer" ? "sheet--answer" : ""}`}>
      <div className="sheet-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label={label}>
        <table ref={tableRef} aria-label={label}>
          <thead>
            <tr>
              {numbers && <th scope="col" className="no" ref={headRef}>{numbersLabel}</th>}
              {columns.map((c) => (
                <th key={c} scope="col" data-column={c} className={isNumeric.has(c) ? "n" : ""}>
                  <span className="cell" title={c}>{c}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => {
              const line = lines.get(i);
              return (
                <tr key={i} className={line ? "struck" : ""}>
                  {numbers && (
                    <th scope="row" className="no">
                      {line && onMark ? (
                        <button type="button" className="mk--button" title={line.says} onClick={() => onMark(line)}>{numbers[i]}</button>
                      ) : (
                        numbers[i]
                      )}
                      {line && <span className="sr">, {line.says}</span>}
                    </th>
                  )}
                  {columns.map((c, j) => {
                    const mark = cells.get(`${i}|${c}`);
                    const blank = isMissing(row[c]) && !String(row[c] ?? "").trim();
                    const text = blank ? "" : cellText(row[c], sourceOf(sourceColumns, c));
                    return (
                      <td key={c} className={`${isNumeric.has(c) ? "n" : ""} ${mark ? "hot" : ""}`}>
                        <span className="cell" title={text.length > 30 ? text.slice(0, MAX_TITLE) : undefined}>
                          {mark ? (
                            <Mark mark={mark} seed={i + 3} draw={draw} onMark={onMark} blank={blank}>
                              {blank ? "?" : text.slice(0, MAX_CELL)}
                            </Mark>
                          ) : blank && blankText ? (
                            <span className="no-value">{blankText}</span>
                          ) : (
                            text.slice(0, MAX_CELL)
                          )}
                        </span>
                        {j === 0 && line?.drawn && lineWidth > 0 && <Ink type="strike" width={lineWidth} height={36} seed={i + 3} draw={draw} delay={line.delay} />}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {(shown.length < rows.length || total > rows.length) && (
        <p className="sheet-foot">
          <span role="status">
            {total > shown.length ? `First ${shown.length} of ${total.toLocaleString("en-US")} rows` : `All ${total.toLocaleString("en-US")} rows`}
          </span>
          {shown.length < rows.length && (
            <button type="button" className="link" onClick={() => {
              setShowAll(true);
              scrollRef.current.focus({ preventScroll: true }); // This button goes away.
            }}>
              {rows.length === total ? `Show all ${total}` : `Show ${rows.length}`}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
