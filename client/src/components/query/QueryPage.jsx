import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { QueryInput } from "./QueryInput.jsx";
import { QueryHistory } from "./QueryHistory.jsx";
import { ChartRenderer } from "./ChartRenderer.jsx";
import { ResultsTable } from "./ResultsTable.jsx";
import { LoadingDots } from "../common/LoadingDots.jsx";

export function QueryPage() {
  const { queryHistory, activeQuery, queryLoading, setNlQuery } = useDataDoc();
  const location = useLocation();
  console.log("PREFILL SQL:", location.state);

  useEffect(() => {
    if (location.state?.prefillSQL) {
      setNlQuery(location.state.prefillSQL);
      // Clear state immediately so it doesn't persist unexpectedly.
      window.history.replaceState({}, document.title);
    }
  }, [location.state, setNlQuery]);

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header">
        <h2 className="dd-page-title">Query Engine</h2>
        <p className="dd-page-desc">Ask questions about your data in plain English</p>
      </div>

      <QueryInput />

      <div className="dd-query-layout">
        <QueryHistory />

        <div className="dd-results-panel">
          {queryLoading && (
            <div className="dd-card">
              <div className="dd-loading-card">
                <LoadingDots />
                <p className="dd-loading-text">Generating SQL & executing query...</p>
              </div>
            </div>
          )}

          {activeQuery && !queryLoading && (
            <div className="dd-result-block">
              <div className="dd-card">
                <div className="dd-sql-header">
                  <div className="dd-sql-title-block">
                    <h3 className="dd-card-title dd-card-title-tight">{activeQuery.question}</h3>
                    <p className="dd-sql-explain">{activeQuery.explanation}</p>
                  </div>
                  <span className="dd-chart-badge">{activeQuery.chart_type}</span>
                </div>
                <div className="dd-sql-block">
                  <code className="dd-sql-code">{activeQuery.sql}</code>
                </div>
              </div>

              {activeQuery.chart_type !== "table" && activeQuery.chart_config?.x_column && (
                <div className="dd-card">
                  <ChartRenderer
                    data={activeQuery.result}
                    chartType={activeQuery.chart_type}
                    config={activeQuery.chart_config}
                  />
                </div>
              )}

              <ResultsTable
                columns={activeQuery.result.columns}
                rows={activeQuery.result.rows}
                titleRight={activeQuery.result.rows.length}
              />
            </div>
          )}

          {!activeQuery && !queryLoading && queryHistory.length === 0 && (
            <div className="dd-card dd-empty-query">
              <div className="dd-empty-icon">⌘</div>
              <h3 className="dd-empty-title">Ask your first question</h3>
              <p className="dd-empty-desc">
                Type a question above and DataDoc AI will generate SQL, run it, and visualize results.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
