import { useEffect, useRef } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { NOT_SET_UP } from "../../hooks/useGemini.js";
import { sqlHelp } from "../../lib/askBox.js";
import { AiNotice } from "../common/AiNotice.jsx";

const FIRST_SQL = "SELECT * FROM data LIMIT 10";

/** SQL that didn't run, with a way to fix it. */
export function SqlTrouble() {
  const { failedSql, columns, secondTable, nlQuery, setNlQuery, queryInputRef, setError } = useDataDoc();
  if (!failedSql) return null;
  const { problem, hint, fix } = sqlHelp(failedSql.message, failedSql.sql, [...columns, ...(secondTable?.columns ?? [])]);
  const edit = (sql) => {
    setNlQuery(sql);
    setError("");
    queryInputRef.current?.focus();
  };
  return (
    <div className="notice notice--error ask-trouble" role="alert">
      <p>
        <strong>{failedSql.byAi ? "Gemini's SQL didn't run." : "This SQL didn't run."}</strong> {problem}
      </p>
      {hint && <p>{hint}</p>}
      {failedSql.byAi && (
        <pre tabIndex={0} aria-label="The SQL Gemini wrote">
          <code>{failedSql.sql}</code>
        </pre>
      )}
      {(fix || nlQuery.trim() !== failedSql.sql.trim()) && (
        <button type="button" className="btn btn--small" onClick={() => edit(fix?.sql ?? failedSql.sql)}>
          {fix?.label ?? "Edit this SQL"}
        </button>
      )}
    </div>
  );
}

/** The AI didn't answer. Says what still works. */
export function AiTrouble() {
  const { aiError, aiErrorPage, queryLoading, isSample, nlQuery, setNlQuery, submitQuery, queryInputRef } = useDataDoc();
  const isShown = Boolean(aiError && aiErrorPage === "ask" && !queryLoading);
  const ref = useRef(null);
  // On a small phone its buttons can be under the tabs.
  useEffect(() => {
    if (isShown) ref.current.scrollIntoView?.({ block: "nearest" });
  }, [isShown]);
  if (!isShown) return null;
  return (
    <div className="ask-trouble ask-trouble--ai" ref={ref}>
      <AiNotice message={aiError}>
        <p>SQL still works, and so do the {isSample ? "five questions" : "questions"} above. Your question is still in the box.</p>
        <div className="actions">
          {aiError !== NOT_SET_UP && nlQuery.trim() && (
            <button type="button" className="btn btn--small" onClick={() => submitQuery()}>
              Ask again
            </button>
          )}
          <button
            type="button"
            className="btn btn--small btn--line"
            onClick={() => {
              setNlQuery(FIRST_SQL);
              queryInputRef.current?.focus();
            }}
          >
            Start with some SQL
          </button>
        </div>
      </AiNotice>
    </div>
  );
}
