import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { quoteIdent } from "../../lib/sqlParser.js";
import { NextStep } from "../common/NextStep.jsx";
import { PenLoader } from "../common/PenLoader.jsx";
import { Answer } from "./Answer.jsx";
import { QueryHistory } from "./QueryHistory.jsx";
import { QueryInput } from "./QueryInput.jsx";
import { QuestionStrip } from "./QuestionStrip.jsx";
import { AiTrouble, SqlTrouble } from "./Troubles.jsx";
import "../../styles/ask.css";

const SLOW_AFTER = 8000;
const MAX_COLUMNS = 24;

function Waiting() {
  const { askedQuestion, stopWaiting, queryInputRef } = useDataDoc();
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="ask-waiting">
      <PenLoader />
      <div role="status">
        <p>
          <strong>Gemini is writing the SQL for “{askedQuestion}”</strong>
        </p>
        {isSlow && <p>Still going. When Gemini is busy, this can take up to a minute.</p>}
      </div>
      <button
        type="button"
        className="link"
        onClick={() => {
          stopWaiting();
          queryInputRef.current?.focus(); // The question is still there.
        }}
      >
        Stop waiting
      </button>
    </div>
  );
}

/** Nothing asked yet: the names to use in a question. A click puts one in the box. */
function NothingYet() {
  const { columns, nlQuery, setNlQuery, queryInputRef } = useDataDoc();
  const more = columns.length - MAX_COLUMNS;
  return (
    <div className="ask-empty">
      <h2>Nothing asked yet</h2>
      <p>Press one of the questions above, or write your own. These are the columns you can ask about. Press one to put its name in the box.</p>
      <ul>
        {columns.slice(0, MAX_COLUMNS).map((c) => (
          <li key={c}>
            <button
              type="button"
              title={c}
              onClick={() => {
                setNlQuery(`${nlQuery}${nlQuery && !/\s$/.test(nlQuery) ? " " : ""}${quoteIdent(c)} `);
                queryInputRef.current?.focus();
              }}
            >
              {c}
            </button>
          </li>
        ))}
      </ul>
      {more > 0 && <p>And {more} more, listed under Data.</p>}
    </div>
  );
}

export function QueryPage() {
  const { activeQuery, queryLoading, failedSql, setError, aiError, aiErrorPage } = useDataDoc();
  const trouble = queryLoading ? "waiting" : failedSql ? failedSql.sql : aiErrorPage === "ask" ? aiError : "";
  const [oldId, setOldId] = useState(null); // The answer that was there first, so it isn't read as the reply.
  const shownId = useRef(activeQuery?.id); // From the last render: an answer that arrives together with the trouble is new.
  useLayoutEffect(() => setOldId(trouble ? shownId.current : null), [trouble]);
  useLayoutEffect(() => {
    shownId.current = activeQuery?.id;
  }, [activeQuery?.id]);
  const hasFailedSql = useRef(false);
  const resultRef = useRef(null);

  // A new answer can land below the screen (small phones, long pages), so bring it into view.
  useEffect(() => {
    const top = resultRef.current?.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.7) resultRef.current.scrollIntoView?.({ block: "start" });
  }, [activeQuery?.id]);

  // The error belongs to this page's box, so it doesn't follow to the next page.
  useEffect(() => {
    hasFailedSql.current = Boolean(failedSql);
  }, [failedSql]);
  useEffect(
    () => () => {
      if (hasFailedSql.current) setError("");
    },
    [setError]
  );

  return (
    <>
      <h1 className="sr">Ask</h1>
      <QueryInput />
      <QuestionStrip />
      <SqlTrouble />
      <AiTrouble />
      {queryLoading && <Waiting />}
      {activeQuery ? (
        <div className="ask-work">
          <article className="ask-answer" ref={resultRef} key={activeQuery.id} aria-labelledby="answer-title">
            {activeQuery.id === oldId && <p className="ask-old">Your last answer</p>}
            <Answer entry={activeQuery} />
            <NextStep to={ROUTES.INSIGHTS} label="See the summary">
              Done asking? The summary puts the grade, the problems and your questions in one report.
            </NextStep>
          </article>
          <QueryHistory />
        </div>
      ) : (
        !queryLoading && <NothingYet />
      )}
    </>
  );
}
