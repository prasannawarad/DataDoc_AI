import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";

export function QueryInput() {
  const {
    csvData,
    columns,
    columnTypes,
    nlQuery,
    setNlQuery,
    queryLoading,
    submitQuery,
    queryInputRef,
    queryHistory,
  } = useDataDoc();
  const location = useLocation();

  useEffect(() => {
    if (location.state?.prefillSQL) {
      setNlQuery(location.state.prefillSQL);
      // Clear state immediately so it doesn't prefill again later.
      window.history.replaceState({}, document.title);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // read once on mount only

  if (!csvData) return null;

  return (
    <div className="dd-query-input-card">
      <div className="dd-query-row">
        <input
          ref={queryInputRef}
          type="text"
          className="dd-input dd-input--query"
          placeholder="e.g. What are the top 10 products by revenue?"
          value={nlQuery}
          onChange={(e) => setNlQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submitQuery()}
          disabled={queryLoading}
        />
        <button
          type="button"
          onClick={submitQuery}
          disabled={queryLoading || !nlQuery.trim()}
          className={`dd-btn-primary dd-btn-primary--query hover-lift ${
            queryLoading || !nlQuery.trim() ? "dd-btn-primary--disabled" : ""
          }`}
        >
          {queryLoading ? "⏳" : "Ask →"}
        </button>
      </div>

      {queryHistory.length === 0 && (
        <div className="dd-suggest-row">
          {[
            `Show me the first 10 rows`,
            `How many unique values in ${columns[0]}?`,
            columns.filter((c) => columnTypes[c] === "number")[0]
              ? `What's the average ${
                  columns.filter((c) => columnTypes[c] === "number")[0]
                }?`
              : `Count rows grouped by ${columns[0]}`,
          ].map((q, i) => (
            <button key={i} type="button" onClick={() => setNlQuery(q)} className="dd-suggest-chip hover-lift">
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
