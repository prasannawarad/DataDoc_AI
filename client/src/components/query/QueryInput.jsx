import { useEffect } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { SENDS } from "../../lib/aiPayload.js";
import { boxMode } from "../../lib/askBox.js";
import { WhatIsSent } from "../common/WhatIsSent.jsx";

const isTyping = (el) => el?.closest?.("input, textarea, select, [contenteditable]");

/** Says where "Run" sends the text, while it is being typed. */
function WhereItGoes({ mode, secondTable, isSample }) {
  const sends = `${SENDS.query}${secondTable ? `, for both tables. The second one is called ${secondTable.name}` : ""}`;
  const names = (
    <>
      <code>data</code>
      {secondTable && <> and <code>{secondTable.name}</code></>}
    </>
  );
  if (mode === "sql") {
    return <><strong>This is SQL.</strong> It runs in your browser. Nothing is sent.</>;
  }
  if (mode === "almost") {
    return <><strong>Almost SQL.</strong> SELECT … FROM <code>data</code> runs in your browser. As it is now, this goes to Google Gemini as a question, with {sends.replace("your question, ", "")}.</>;
  }
  if (mode === "question") {
    return <><strong>This is a question.</strong> It sends Google Gemini {sends}. Gemini writes the SQL, which runs in your browser.</>;
  }
  if (isSample && secondTable?.name === "customers") {
    return <>This sample has two tables: <code>data</code> (the orders) and <code>customers</code>. SQL runs in your browser. A question in plain English goes to Google Gemini, with column names and a few example values.</>;
  }
  return <>SQL runs in your browser, and your {secondTable ? "tables are" : "table is"} called {names}. A question in plain English goes to Google Gemini, with column names and a few example values.</>;
}

export function QueryInput() {
  const { nlQuery, setNlQuery, queryLoading, submitQuery, questionPayload, queryInputRef, secondTable, isSample } = useDataDoc();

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

  const mode = boxMode(nlQuery, ["data", ...(secondTable ? [secondTable.name] : [])]);
  const goesToAi = mode === "question" || mode === "almost";
  // SQL can run while the AI works on a question.
  const isBusy = queryLoading && goesToAi;

  return (
    <div className="ask-box on-blue">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === "empty") queryInputRef.current?.focus();
          else if (!isBusy) submitQuery();
        }}
      >
        <textarea
          ref={queryInputRef}
          className={mode === "sql" ? "ask-sql" : ""}
          aria-label="Question or SQL"
          aria-describedby="where-it-goes"
          placeholder="Ask a question, or type SELECT …"
          rows={Math.min(8, Math.max(nlQuery.split("\n").length, Math.ceil(nlQuery.length / 75)))}
          spellCheck={false}
          value={nlQuery}
          onChange={(e) => setNlQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }}
        />
        <button type="submit" disabled={isBusy} className="btn btn--marker">
          {goesToAi ? (isBusy ? "Asking…" : "Ask Gemini") : "Run"}
        </button>
      </form>
      <p id="where-it-goes" className="ask-where" role="status">
        <WhereItGoes mode={mode} secondTable={secondTable} isSample={isSample} />
      </p>
      <div className="ask-under">
        {goesToAi && <WhatIsSent getPayload={() => questionPayload(nlQuery.trim())} />}
        <p className="ask-keys">
          <kbd>/</kbd> to type here, <kbd>Enter</kbd> to run, <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line
        </p>
      </div>
    </div>
  );
}
