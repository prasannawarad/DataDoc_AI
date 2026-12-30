import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";
import { exportReport } from "../../lib/reportExport.js";
import { AiNotice } from "../common/AiNotice.jsx";
import { LoadingDots } from "../common/LoadingDots.jsx";
import { DataQualityCard } from "./DataQualityCard.jsx";
import { FindingsCard } from "./FindingsCard.jsx";
import { SuggestedQueries } from "./SuggestedQueries.jsx";

function stripHtml(str) {
  return typeof str === "string"
    ? str.replace(/<[^>]*>/g, "").replace(/&[a-z]+;/gi, " ").trim()
    : "";
}

/** The AI returns the steps as lines, sometimes numbered or dashed. */
const toSteps = (text) =>
  stripHtml(text)
    .split(/\n|(?=\d+\.\s)/)
    .map((s) => s.trim().replace(/^\d+\.\s*/, "").replace(/^-+\s*/, ""))
    .filter(Boolean);

export function InsightsPage() {
  const {
    csvData,
    columns,
    columnTypes,
    insights,
    insightsLoading,
    generateInsights,
    insightsBootKey,
    qualityReport,
    queryHistory,
    aiError,
  } = useDataDoc();
  const askedFor = useRef(null);

  // Asks once per file when the page opens. After a failure it waits for "Try again".
  useEffect(() => {
    if (!csvData || insights || insightsLoading || askedFor.current === insightsBootKey) return;
    askedFor.current = insightsBootKey;
    generateInsights();
  }, [csvData, insightsBootKey, insights, insightsLoading, generateInsights]);

  const topIssue = insights?.issue_insights?.[0];
  const steps = toSteps(topIssue?.recommendation);

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header dd-page-header--split">
        <div>
          <h2 className="dd-page-title">Insights</h2>
          <p className="dd-page-desc">Quality results, plus a written summary from AI</p>
        </div>
        <div className="dd-page-actions">
          {insights && (
            <button type="button" onClick={generateInsights} disabled={insightsLoading} className="dd-btn-quiet">
              Ask AI again
            </button>
          )}
          <button
            type="button"
            onClick={() => exportReport({ columns, columnTypes, qualityReport, queryHistory, insights })}
            className="dd-btn-primary"
          >
            Export report
          </button>
        </div>
      </div>

      {insightsLoading && (
        <div className="dd-card dd-insights-loading" role="status">
          <LoadingDots />
          <p className="dd-loading-text">AI is reading the column list, first rows and quality results...</p>
        </div>
      )}

      {!insightsLoading && (
        <AiNotice message={aiError}>
          The quality results below don&apos;t need AI, and neither does <Link to={ROUTES.QUERY}>SQL on the Query page</Link>.{" "}
          <button type="button" className="dd-link-btn" onClick={generateInsights}>
            Try AI again
          </button>
        </AiNotice>
      )}

      {topIssue && steps.length > 0 && (
        <div className="dd-card dd-card--accent-border">
          <h3 className="dd-card-title">Start here</h3>
          <p className="dd-insights-summary">{topIssue.issue.description}</p>
          <ul className="dd-insights-steps">
            {steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </div>
      )}

      {typeof insights?.summary === "string" && insights.summary.trim() && (
        <div className="dd-card dd-card--accent-border">
          <p className="dd-insights-summary">{insights.summary}</p>
        </div>
      )}

      {insights?.key_stats?.length > 0 && (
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

      <DataQualityCard qualityReport={qualityReport} />
      <FindingsCard findings={insights?.findings} />
      <SuggestedQueries queries={insights?.suggested_queries} />
    </div>
  );
}
