import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { count, endedEarly, plainIssue, rowsLeft } from "../../lib/issueText.js";
import { issueFacts, linesName, viewIssue } from "../../lib/issueView.js";
import { MarkedTable } from "../common/MarkedTable.jsx";
import { SqlBlock } from "../common/SqlBlock.jsx";
import { Switch } from "../common/Switch.jsx";
import { CountBars } from "./CountBars.jsx";

const FIRST_ROWS = 12; // So the SQL and the next step stay within reach.
const NO_FIX = "We can't clean this one for you: only you know what was meant.";

function tryView(issue, table, options) {
  try {
    return viewIssue(issue, table, options);
  } catch (err) {
    return { error: err.message };
  }
}

/**
 * One problem: its rows with marks, or the cleaned result, then the SQL and the way on. The queries run in the
 * app's own engine, but don't enter the history: that is for questions people ask.
 * focusTitle: move the keyboard there, after "Next problem" replaced the page's content.
 */
export function OpenProblem({ issue, table, columnProfile, position, total, onNext, nextLabel, focusTitle }) {
  const { runSql, setNlQuery, queryInputRef } = useDataDoc();
  const navigate = useNavigate();
  const [cleaned, setCleaned] = useState(false);
  const titleRef = useRef(null);
  const stepRef = useRef(null);

  useEffect(() => {
    if (!focusTitle) return;
    stepRef.current.scrollIntoView?.({ block: "start" });
    titleRef.current.focus({ preventScroll: true });
  }, [focusTitle]);

  const words = useMemo(() => plainIssue(issue, issueFacts(issue, table, columnProfile)), [issue, table, columnProfile]);
  const view = useMemo(() => tryView(issue, table, { cleaned }), [issue, table, cleaned]);
  const rowCount = table.rows.length;
  const left = rowsLeft(issue, rowCount);
  const showsRows = words.view === "The rows" || words.view === "The repeats"; // And not a list of values.
  const sql = cleaned ? issue.sql : issue.viewSql;

  const editInAsk = () => {
    const details = cleaned
      ? { question: `${words.title}: ${words.fix.toLowerCase()}`, explanation: words.fixNote }
      : { question: words.title, explanation: words.reason };
    if (!runSql(sql, details)) return;
    setNlQuery(sql);
    navigate(ROUTES.QUERY);
    setTimeout(() => queryInputRef.current?.focus(), 0); // Once that page is there.
  };

  return (
    <article className="pb-open" aria-labelledby="problem-title">
      <div className="pb-head">
        <div>
          <p className="pb-step" ref={stepRef}>
            {issue.severity === "info" ? "Good to know" : `Problem ${position} of ${total}`}
          </p>
          <h1 id="problem-title" ref={titleRef} tabIndex={-1}>
            {words.title}
          </h1>
          <p className="pb-reason" role="status">
            {cleaned && left !== null && `${left.toLocaleString("en-US")} of ${count(rowCount, "row")} ${left === 1 ? "is" : "are"} left. `}
            {cleaned ? words.fixNote : words.reason}
            {!words.fix && ` ${NO_FIX}`}
          </p>
        </div>
        {words.fix && (
          <Switch
            label="As it is, or cleaned"
            value={cleaned ? "cleaned" : "asIs"}
            onChange={(v) => setCleaned(v === "cleaned")}
            options={[
              { value: "asIs", label: left === null || !showsRows ? words.view : `${words.view} (${(issue.affectedRows + endedEarly(issue)).toLocaleString("en-US")})` },
              { value: "cleaned", label: left === null ? words.fix : `${words.fix} (${left.toLocaleString("en-US")})`, tone: "blue" },
            ]}
          />
        )}
      </div>

      {view.error ? (
        <div className="notice notice--error pb-notice" role="alert">
          <p>
            <strong>This query didn&apos;t run.</strong> {view.error}
          </p>
        </div>
      ) : (
        <div className={cleaned ? "pb-cleaned" : ""} key={String(cleaned)}>
          {issue.issue === "inconsistent_categories" && <CountBars view={view} />}
          {view.total === 0 ? (
            <p className="pb-empty">No rows are left.</p>
          ) : (
            <MarkedTable
              columns={view.columns}
              rows={view.rows}
              sourceColumns={view.sourceColumns}
              numbers={view.numbers}
              numbersLabel={showsRows ? linesName(table.rowLines) : `in ${linesName(table.rowLines)}s`}
              marks={view.marks}
              total={view.total}
              firstRows={FIRST_ROWS}
              focusColumn={view.marks[0]?.column ?? issue.column}
              tone={cleaned ? "answer" : undefined}
              label={cleaned ? `Cleaned result: ${words.title}` : words.title}
            />
          )}
          {!cleaned && words.rowsNote && <p className="pb-note">{words.rowsNote}</p>}
        </div>
      )}

      <div className="pb-after">
        <div>
          <SqlBlock sql={sql} onEdit={editInAsk} />
          {!cleaned && words.sqlNote && <p className="pb-technical">{words.sqlNote}</p>}
          <p className="pb-technical">In technical terms: {words.technical}</p>
        </div>
        {onNext ? (
          <button type="button" className="btn btn--blue" onClick={onNext}>
            {nextLabel}
          </button>
        ) : (
          <Link className="btn btn--blue" to={ROUTES.QUERY}>
            Now ask a question
          </Link>
        )}
      </div>
    </article>
  );
}
