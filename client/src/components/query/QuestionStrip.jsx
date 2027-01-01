import { useEffect, useMemo, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { TOUR_QUESTIONS } from "../../lib/sampleData.js";
import { getStarters } from "../../lib/starters.js";
import { Ink } from "../common/Ink.jsx";

const NEEDED_COLUMNS = ["customer_id", "segment"];

/**
 * Ready-made questions with their own SQL: the tour for the sample, starters for other files. One is done once its
 * SQL is in the history, and then opens that answer instead of running again.
 */
export function QuestionStrip() {
  const { isSample, tourOpen, setTourOpen, columnProfile, queryHistory, activeQuery, setActiveQueryIdx, runSql, secondTable, restoreSampleCustomers } =
    useDataDoc();
  const [waitsForCustomers, setWaitsForCustomers] = useState(null); // The step that can't run, to explain it.
  const questions = useMemo(() => (isSample ? TOUR_QUESTIONS : getStarters(columnProfile)), [isSample, columnProfile]);
  const hasCustomers = secondTable?.name === "customers" && NEEDED_COLUMNS.every((c) => secondTable.columns.includes(c));

  // "Load customers" was pressed for this step, so go on with it.
  useEffect(() => {
    if (!waitsForCustomers || !hasCustomers) return;
    setWaitsForCustomers(null);
    runSql(waitsForCustomers.sql, waitsForCustomers);
  }, [waitsForCustomers, hasCustomers, runSql]);

  if (isSample && !tourOpen) {
    return (
      <div className="ask-strip-head">
        <button type="button" className="link" onClick={() => setTourOpen(true)}>
          Show the five questions
        </button>
      </div>
    );
  }

  const historyIndex = (question) => queryHistory.findIndex((entry) => entry.sql === question.sql);
  const doneCount = questions.filter((q) => historyIndex(q) !== -1).length;

  const open = (question) => {
    const done = historyIndex(question);
    setWaitsForCustomers(null);
    if (done !== -1) setActiveQueryIdx(done);
    else if (question.needsSecondTable && !hasCustomers) setWaitsForCustomers(question);
    else runSql(question.sql, question);
  };

  return (
    <section className="ask-strip" aria-label="Questions to try">
      <div className="ask-strip-head">
        <p>
          <strong>{isSample ? "Five questions to try, no AI needed" : "Questions to try, no AI needed"}</strong>{" "}
          {isSample && `${doneCount} of ${questions.length} done`}
        </p>
        {isSample && (
          <button type="button" className="link" onClick={() => setTourOpen(false)}>
            Hide
          </button>
        )}
      </div>
      <ol>
        {questions.map((question, i) => {
          const isDone = historyIndex(question) !== -1;
          return (
            <li key={question.id}>
              <button type="button" aria-current={activeQuery?.sql === question.sql ? "true" : undefined} onClick={() => open(question)}>
                <span className="ask-number" aria-hidden="true">
                  {isDone ? <Ink type="tick" width={18} height={17} inline /> : i + 1}
                </span>
                <span>
                  {question.question}
                  {isDone && <span className="sr">, done</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {waitsForCustomers && !hasCustomers && (
        <div className="ask-blocked">
          <p>
            This question joins the sample customers table, which isn&apos;t loaded.
            {secondTable && ` Loading it replaces “${secondTable.name}”.`}
          </p>
          <button type="button" className="btn btn--small" onClick={restoreSampleCustomers}>
            Load customers and run it
          </button>
        </div>
      )}
    </section>
  );
}
