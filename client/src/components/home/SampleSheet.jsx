import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import sample from "../../lib/homeSample.json";
import { Ink, Marked } from "../common/Ink.jsx";
import { ProblemSlip } from "./ProblemSlip.jsx";
import { useIsPhone } from "./useHome.js";

const { columns, rows, problems } = sample;
const PHONE_COLUMNS = ["region", "product", "quantity", "Unit Price"];
/** Columns CSS hides when the notes need the room. */
const HIDES = { order_date: "home-wide", customer_id: "home-wide", category: "home-wide", channel: "home-tablet", revenue: "home-tablet" };
const NUMBERS = new Set(["quantity", "Unit Price", "revenue"]);
const LETTERS = "ABCDEFGHIJ";
const FIRST_MARK = 0.3; // Seconds until the pen starts, then between two rows.
const NEXT_MARK = 0.3;

const marked = rows.filter((r) => r.problem);
const WORST = "14900";
const PULSE = FIRST_MARK + marked.length * NEXT_MARK + 0.9;
const startOf = (row) => FIRST_MARK + marked.indexOf(row) * NEXT_MARK;

function Cell({ row, column }) {
  const text = row.cells[columns.indexOf(column)];
  const mark = row.marks?.[column];
  if (!mark) return text;
  const delay = startOf(row) + (column === "revenue" ? 0.15 : 0);
  return (
    <Marked
      mark={mark}
      seed={row.line}
      draw
      delay={delay}
      className={`mk ${text ? "" : "mk--blank"} ${text === WORST ? "home-pulse" : ""}`}
      style={text === WORST ? { animationDelay: `${PULSE}s` } : undefined}
    >
      {text || <><span aria-hidden="true">?</span><span className="sr">blank</span></>}
    </Marked>
  );
}

function Note({ row, isOpen }) {
  const delay = startOf(row) + 0.2;
  return (
    <button type="button" className="home-note" aria-expanded={isOpen} style={{ animationDelay: `${delay}s` }}>
      <span className="home-note-arrow"><Ink type="arrow" width={34} height={20} draw delay={delay} /></span>
      <span>{row.note}<span className="sr">. Row {row.line}: why it is marked</span></span>
    </button>
  );
}

/** A few rows of the sample file, corrected by the pen. A click on a marked row says why, and can show the sheet without it. */
export function SampleSheet() {
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(null); // { line, place }
  const [cleaned, setCleaned] = useState(null); // A problem's id.
  const sheetRef = useRef(null);
  const undoRef = useRef(null);
  const undoneRef = useRef(null); // The line to go back to after Undo.
  const cleanedFrom = useRef(null);
  const [strikeWidth, setStrikeWidth] = useState(0);

  // The line goes from the first cell to the end of the last one, whatever the widths are.
  // The web font changes them without changing the size of the sheet, so the cells themselves are watched.
  useLayoutEffect(() => {
    const heads = [...sheetRef.current.querySelectorAll("th[data-column]")];
    const measure = () => {
      const shown = heads.filter((th) => th.offsetWidth);
      const last = shown.at(-1);
      if (last) setStrikeWidth(last.offsetLeft + last.offsetWidth - shown[0].offsetLeft);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    heads.forEach((th) => observer.observe(th));
    return () => observer.disconnect();
  }, [isPhone]);

  const shownColumns = isPhone ? PHONE_COLUMNS : columns;
  const openRow = open && rows.find((r) => r.line === open.line);
  const noteOf = (line) => sheetRef.current.querySelector(`[data-line="${line}"] .home-note, [data-note="${line}"] .home-note`);

  // The row that had the keyboard goes away, and so does Undo, so each hands it on.
  useLayoutEffect(() => {
    if (cleaned) undoRef.current.focus();
    else if (undoneRef.current) noteOf(undoneRef.current)?.focus({ preventScroll: true });
    undoneRef.current = null;
  }, [cleaned]);

  const toggle = (row, tr) => {
    if (open?.line === row.line) return setOpen(null);
    const sheet = sheetRef.current.getBoundingClientRect();
    const box = tr.getBoundingClientRect();
    // Under its row, or above it in the lower half, so the slip stays near the sheet.
    const isLow = rows.indexOf(row) >= rows.length / 2;
    setOpen({ line: row.line, place: isLow ? { bottom: sheet.bottom - box.top + 6 } : { top: box.bottom - sheet.top + 6 } });
  };

  // Like a menu: Escape or a press anywhere else closes it. Marked rows do that themselves, in toggle().
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && close();
    const onPress = (e) => !e.target.closest(".home-slip, .home-has") && setOpen(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  });
  const close = () => {
    noteOf(open.line)?.focus({ preventScroll: true });
    setOpen(null);
  };
  const clean = () => {
    cleanedFrom.current = open.line;
    setCleaned(openRow.problem);
    setOpen(null);
  };
  const undo = () => {
    undoneRef.current = cleanedFrom.current;
    setCleaned(null);
  };

  return (
    <section className="home-sample" aria-label="The sample file, marked up">
      <div className={`home-strip ${cleaned ? "home-strip--clean" : ""}`}>
        <strong className="home-tab">{sample.fileName}</strong>
        <span className="home-of">{rows.length} of its {sample.rowCount} rows</span>
        <p className="home-state" role="status">
          {cleaned
            ? <>{problems[cleaned].kind === "duplicates" ? "Repeats removed" : "Without those rows"}: {problems[cleaned].left} rows left. <span>The file isn&apos;t changed.</span></>
            : isPhone ? "Tap a red note" : "Click a red mark to see why"}
        </p>
        {cleaned && <button type="button" className="link" ref={undoRef} onClick={undo}>Undo</button>}
      </div>

      <div className="home-sheet" ref={sheetRef}>
        <div className="home-scroll">
          <table>
            <caption className="sr">{rows.length} rows of {sample.fileName}, with the problems DataDoc marked</caption>
            <thead>
              <tr className="home-letters" aria-hidden="true">
                <td className="home-no" />
                {shownColumns.map((c) => <td key={c} className={HIDES[c] ?? ""}>{LETTERS[columns.indexOf(c)]}</td>)}
                {!isPhone && <td />}
              </tr>
              <tr>
                <th scope="col" className="home-no"><span className="sr">Row </span>1</th>
                {shownColumns.map((c) => (
                  <th key={c} scope="col" data-column={c} className={`${NUMBERS.has(c) ? "n" : ""} ${HIDES[c] ?? ""}`}>{c}</th>
                ))}
                {!isPhone && <th scope="col"><span className="sr">Note</span></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const isOpen = open?.line === row.line;
                const next = rows.slice(i + 1).find((r) => !cleaned || r.problem !== cleaned);
                const classes = [
                  row.problem && "home-has",
                  isOpen && "home-lit",
                  row.problem && row.problem === cleaned && "home-gone",
                  next && next.line !== row.line + 1 && "home-skip",
                ].filter(Boolean).join(" ");
                // The note is the button; a click anywhere on the row is a bigger target for the same thing.
                const onClick = row.problem && ((e) => {
                  const main = e.currentTarget.dataset.note ? e.currentTarget.previousElementSibling : e.currentTarget;
                  toggle(row, main);
                });
                const note = row.problem && <Note row={row} isOpen={isOpen} />;
                const hasNoteRow = isPhone && note;
                return (
                  <Fragment key={row.line}>
                    <tr data-line={row.line} className={hasNoteRow ? classes.replace("home-skip", "") : classes} onClick={onClick}>
                      <th scope="row" className="home-no"><div>{row.line}</div></th>
                      {shownColumns.map((c, j) => (
                        <td key={c} className={`${NUMBERS.has(c) ? "n" : ""} ${HIDES[c] ?? ""} ${row.marks?.[c] ? "hot" : ""}`}>
                          <div><Cell row={row} column={c} /></div>
                          {j === 0 && row.marks?.["*"] && strikeWidth > 0 && (
                            <Ink type="strike" width={strikeWidth} height={38} seed={row.line} draw delay={startOf(row)} />
                          )}
                        </td>
                      ))}
                      {!isPhone && <td className="home-note-cell"><div>{note}</div></td>}
                    </tr>
                    {hasNoteRow && (
                      <tr data-note={row.line} className={`${classes} home-note-row`} onClick={onClick}>
                        <td colSpan={shownColumns.length + 1}><div>{note}</div></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {openRow && (
          <ProblemSlip
            key={open.line}
            id={openRow.problem}
            problem={problems[openRow.problem]}
            place={isPhone ? undefined : open.place}
            onClose={close}
            onLeave={() => setOpen(null)}
            onClean={clean}
          />
        )}
      </div>
    </section>
  );
}
