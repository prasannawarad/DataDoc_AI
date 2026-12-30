import { useEffect, useRef } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { QueryInput } from "./QueryInput.jsx";
import { QueryHistory } from "./QueryHistory.jsx";
import { ChartRenderer } from "./ChartRenderer.jsx";
import { ResultsTable } from "./ResultsTable.jsx";
import { RefinementChips } from "./RefinementChips.jsx";
import { TourPanel } from "./TourPanel.jsx";
import { AiNotice } from "../common/AiNotice.jsx";
import { LoadingDots } from "../common/LoadingDots.jsx";

export function QueryPage() {
  const { queryHistory, activeQuery, queryLoading, aiError, isSample, tourOpen, setTourOpen, setNlQuery, queryInputRef } =
    useDataDoc();
  const resultRef = useRef(null);

  // A new result can land below the screen (small phones, long pages), so bring it into view.
  useEffect(() => {
    const top = resultRef.current?.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.7) resultRef.current.scrollIntoView?.({ block: "start" });
  }, [activeQuery?.id]);

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header">
        <h2 className="dd-page-title">Query</h2>
        <p className="dd-page-desc">Use SQL or plain English. Queries only read your data, never change it.</p>
      </div>

      <TourPanel />
      <QueryInput />

      <AiNotice message={aiError}>
        SQL still works: try <code>SELECT * FROM data LIMIT 10</code>
        {isSample && !tourOpen ? (
          <>
            , or{" "}
            <button type="button" className="dd-link-btn" onClick={() => setTourOpen(true)}>
              open the guided tour
            </button>
            .
          </>
        ) : (
          isSample ? ", or carry on with the guided tour above." : "."
        )}
      </AiNotice>

      <div className="dd-query-layout">
        <QueryHistory />

        <div className="dd-results-panel">
          {queryLoading && (
            <div className="dd-card dd-loading-card" role="status">
              <LoadingDots />
              <p className="dd-loading-text">AI is writing the SQL...</p>
            </div>
          )}

          {activeQuery && !queryLoading && (
            <div className="dd-result-block" ref={resultRef} key={activeQuery.id}>
              <div className="dd-card">
                <div className="dd-sql-header">
                  <div>
                    <h3 className="dd-result-title">{activeQuery.question}</h3>
                    <p className="dd-sql-explain">{activeQuery.explanation}</p>
                  </div>
                  <button
                    type="button"
                    className="dd-btn-quiet"
                    onClick={() => {
                      setNlQuery(activeQuery.sql);
                      queryInputRef.current?.focus();
                    }}
                  >
                    Edit SQL
                  </button>
                </div>
                <pre className="dd-sql-block" tabIndex={0} aria-label="SQL">
                  <code className="dd-sql-code">{activeQuery.sql}</code>
                </pre>
              </div>

              {activeQuery.chart_type !== "table" && (
                <ChartRenderer
                  data={activeQuery.result}
                  chartType={activeQuery.chart_type}
                  config={activeQuery.chart_config}
                />
              )}

              <ResultsTable columns={activeQuery.result.columns} rows={activeQuery.result.rows} />
              <RefinementChips />
            </div>
          )}

          {queryHistory.length === 0 && !queryLoading && (
            <div className="dd-card dd-empty-query">
              <h3 className="dd-empty-title">No queries yet</h3>
              <p className="dd-empty-desc">Results show up here, and every query you run is kept in the history.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
