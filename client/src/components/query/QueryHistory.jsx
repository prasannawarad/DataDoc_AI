import { useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { count } from "../../lib/issueText.js";

const FIRST = 8;

/** Every answer of this session, newest first. */
export function QueryHistory() {
  const { queryHistory, activeQueryIdx, setActiveQueryIdx } = useDataDoc();
  const [showAll, setShowAll] = useState(false);
  if (!queryHistory.length) return null;
  const shown = showAll ? queryHistory : queryHistory.slice(0, Math.max(FIRST, activeQueryIdx + 1));

  return (
    <aside className="ask-history" aria-labelledby="history-title">
      <h2 id="history-title">Asked so far</h2>
      <ol>
        {shown.map((q, i) => (
          <li key={q.id}>
            <button type="button" aria-current={activeQueryIdx === i ? "true" : undefined} onClick={() => setActiveQueryIdx(i)}>
              <span className={`ask-history-q ${q.question === q.sql ? "ask-history-sql" : ""}`}>{q.question}</span>
              <small>
                {count(q.result.rows.length, "row")}, {q.timestamp}
              </small>
            </button>
          </li>
        ))}
      </ol>
      {shown.length < queryHistory.length && (
        <button type="button" className="link" onClick={() => setShowAll(true)}>
          Show all {queryHistory.length}
        </button>
      )}
    </aside>
  );
}
