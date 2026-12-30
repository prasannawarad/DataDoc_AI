import { useEffect } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { SENDS } from "../../lib/aiPayload.js";
import { quoteIdent } from "../../lib/sqlParser.js";

/** Starter queries that run at once, without the AI. */
function getExamples(columnProfile) {
  const group = columnProfile.find((p) => p.role === "categorical");
  const number = columnProfile.find((p) => p.role === "currency" && p.type === "number") ?? columnProfile.find((p) => p.role === "measure");
  return [
    { label: "First 10 rows", sql: "SELECT * FROM data LIMIT 10" },
    group && {
      label: `Rows per ${group.column}`,
      sql: `SELECT ${quoteIdent(group.column)}, COUNT(*) AS row_count FROM data GROUP BY ${quoteIdent(group.column)} ORDER BY row_count DESC`,
    },
    number && {
      label: `Average ${number.column}`,
      sql: `SELECT AVG(${quoteIdent(number.column)}) AS average, MIN(${quoteIdent(number.column)}) AS lowest, MAX(${quoteIdent(number.column)}) AS highest FROM data`,
    },
  ].filter(Boolean);
}

const isTyping = (el) => el?.closest?.("input, textarea, select, [contenteditable]");

export function QueryInput() {
  const { columnProfile, nlQuery, setNlQuery, queryLoading, submitQuery, runSql, queryInputRef, queryHistory, secondTable } =
    useDataDoc();

  useEffect(() => {
    const onKeyDown = (e) => {
      const shortcut = (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !isTyping(e.target));
      if (!shortcut) return;
      e.preventDefault();
      queryInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [queryInputRef]);

  const canSubmit = !queryLoading && nlQuery.trim();

  return (
    <div className="dd-query-input-card">
      <form
        className="dd-query-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) submitQuery();
        }}
      >
        <textarea
          ref={queryInputRef}
          className="dd-input dd-input--query"
          aria-label="Question or SQL"
          aria-describedby="query-help"
          placeholder="Ask a question, or type SELECT ..."
          rows={Math.min(8, nlQuery.split("\n").length)}
          spellCheck={false}
          value={nlQuery}
          onChange={(e) => setNlQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }}
        />
        <button type="submit" disabled={!canSubmit} className="dd-btn-primary dd-btn-primary--query">
          {queryLoading ? "Working..." : "Run"}
        </button>
      </form>
      <p id="query-help" className="dd-query-help">
        SQL runs right here, without AI. Your table is called <code>data</code>
        {secondTable && (
          <>
            , and the second one is <code>{secondTable.name}</code>
          </>
        )}
        . Plain English sends Google Gemini {SENDS.query}{secondTable && ", from both tables"}.{" "}
        <span className="dd-shortcuts">
          <kbd>/</kbd> to focus, <kbd>Enter</kbd> to run, <kbd>Shift</kbd>+<kbd>Enter</kbd> for a new line.
        </span>
      </p>

      {queryHistory.length === 0 && (
        <div className="dd-suggest-row">
          {getExamples(columnProfile).map((q) => (
            <button key={q.label} type="button" onClick={() => runSql(q.sql, { question: q.label })} className="dd-suggest-chip">
              {q.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
