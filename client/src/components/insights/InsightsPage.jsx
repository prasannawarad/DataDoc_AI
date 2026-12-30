import { Link } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";
import { SENDS } from "../../lib/aiPayload.js";
import { exportReport } from "../../lib/reportExport.js";
import { AiNotice } from "../common/AiNotice.jsx";
import { LoadingDots } from "../common/LoadingDots.jsx";
import { DataQualityCard } from "./DataQualityCard.jsx";
import { FindingsCard } from "./FindingsCard.jsx";
import { SuggestedQueries } from "./SuggestedQueries.jsx";

function AdviceCard({ advice }) {
  if (!advice.length) return null;
  return (
    <div className="dd-card dd-card--accent-border">
      <h2 className="dd-card-title">Start here</h2>
      <ol className="dd-advice">
        {advice.map(({ issue, explanation, steps }) => (
          <li key={issue.id}>
            <p className="dd-insights-summary">{issue.description}</p>
            {explanation && <p className="dd-advice-why">{explanation}</p>}
            {steps.length > 0 && (
              <ul className="dd-insights-steps">
                {steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function InsightsPage() {
  const { fileName, csvData, columns, columnTypes, insights, insightsLoading, generateInsights, qualityReport, queryHistory, aiError } =
    useDataDoc();

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header dd-page-header--split">
        <div>
          <h1 className="dd-page-title">Insights</h1>
          <p className="dd-page-desc">Quality results, plus a written summary from AI if you ask for one</p>
        </div>
        <button
          type="button"
          onClick={() => exportReport({ fileName, rowCount: csvData.length, columns, columnTypes, qualityReport, queryHistory, insights })}
          className="dd-btn-quiet"
        >
          Export report
        </button>
      </div>

      {!insightsLoading && (
        <AiNotice message={aiError}>
          The quality results below don&apos;t need AI, and neither does <Link to={ROUTES.QUERY}>SQL on the Query page</Link>.
        </AiNotice>
      )}

      {insightsLoading ? (
        <div className="dd-card dd-insights-loading" role="status">
          <LoadingDots />
          <p className="dd-loading-text">AI is writing the summary...</p>
        </div>
      ) : (
        <div className="dd-card dd-ask-ai">
          <p>
            This sends Google Gemini {SENDS.insights}. A second table isn&apos;t sent. Nothing is sent until you click.
          </p>
          <button type="button" className="dd-btn-primary" onClick={generateInsights}>
            {insights ? "Write it again" : "Write AI summary"}
          </button>
        </div>
      )}

      {insights && (
        <>
          <AdviceCard advice={insights.advice} />
          {insights.summary && (
            <div className="dd-card dd-card--accent-border">
              <p className="dd-insights-summary">{insights.summary}</p>
            </div>
          )}
          {insights.key_stats.length > 0 && (
            <div className="dd-key-stats-grid">
              {insights.key_stats.map((s, i) => (
                <div key={i} className="dd-stat-card">
                  <div className="dd-kstat-icon">{s.icon}</div>
                  <div className="dd-kstat-value">{s.value}</div>
                  <div className="dd-kstat-label">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <DataQualityCard qualityReport={qualityReport} />
      <FindingsCard findings={insights?.findings} />
      <SuggestedQueries queries={insights?.suggested_queries} />
    </div>
  );
}
