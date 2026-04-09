import { useEffect, useRef } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { exportReport } from "../../lib/reportExport.js";
import { DataQualityCard } from "./DataQualityCard.jsx";
import { FindingsCard } from "./FindingsCard.jsx";
import { SuggestedQueries } from "./SuggestedQueries.jsx";

function stripHtml(str) {
  return typeof str === "string"
    ? str.replace(/<[^>]*>/g, "").replace(/&[a-z]+;/gi, " ").trim()
    : "";
}

export function InsightsPage() {
  const {
    csvData,
    fileName,
    columns,
    columnTypes,
    insights,
    insightsLoading,
    generateInsights,
    insightsBootKey,
    qualityReport,
    queryHistory,
  } = useDataDoc();
  const autoRunMarker = useRef(null);

  const hasStructuredInsights = !!(
    insights &&
    !insights.text &&
    (insights.summary ||
      insights.key_stats?.length ||
      insights.findings?.length ||
      insights.data_quality ||
      insights.issue_insights?.length)
  );

  const topIssueInsight = insights?.issue_insights?.[0] || null;
  const issueTitle = (() => {
    const issue = topIssueInsight?.issue;
    if (!issue) return "";
    const base = issue.label || issue.title || issue.type || issue.name || "Data quality issue detected";
    const col = issue.column || issue.col || issue.field;
    return col ? `${base} (${col})` : base;
  })();
  const recommendationBullets = (() => {
    const rec = stripHtml(topIssueInsight?.recommendation);
    if (!rec) return [];
    return rec
      .split(/\n|(?=\d+\.\s)/)
      .map((s) => s.trim().replace(/^[\d]+\.\s*/, "").replace(/^-+\s*/, ""))
      .filter(Boolean);
  })();
  const affectedPercentage = topIssueInsight?.issue?.affectedPercentage ?? null;

  useEffect(() => {
    autoRunMarker.current = null;
  }, [insightsBootKey]);

  useEffect(() => {
    return () => {
      autoRunMarker.current = null;
    };
  }, []);

  useEffect(() => {
    if (!csvData || insights || insightsLoading) return;
    const marker = `${fileName}:${insightsBootKey}`;
    if (autoRunMarker.current === marker) return;
    autoRunMarker.current = marker;
    generateInsights();
  }, [csvData, fileName, insightsBootKey, insights, insightsLoading, generateInsights]);

  if (insightsLoading) {
    return <div style={{ padding: 20 }}>Loading insights...</div>;
  }

  if (!insights) {
    return <div style={{ padding: 20 }}>No insights available</div>;
  }

  if (!hasStructuredInsights) {
    return (
      <div style={{ padding: 20 }}>
        <h3>⚠️ Insights (Fallback Mode)</h3>
        <pre>{insights?.text}</pre>
      </div>
    );
  }

  const handleExport = () => {
    exportReport({
      columns,
      columnTypes,
      qualityReport,
      queryHistory,
      insights,
    });
  };

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header">
        <h2 className="dd-page-title">AI Insights</h2>
        <p className="dd-page-desc">Automated analysis powered by Gemini</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={generateInsights} className="dd-link-btn hover-lift">
            ↻ Regenerate
          </button>
          <button type="button" onClick={handleExport} className="dd-btn-primary hover-lift">
            Export Report
          </button>
        </div>
      </div>

      {(issueTitle || recommendationBullets.length > 0) && (
        <div className="dd-card dd-card--accent-border" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Here’s what you should do</h3>

          {issueTitle && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 700 }}>⚠️ Issue:</div>
              <div style={{ marginTop: 4 }}>{issueTitle}</div>
            </div>
          )}

          {recommendationBullets.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 700 }}>💡 Recommendation:</div>
              <ul style={{ marginTop: 6, marginBottom: 0, paddingLeft: 18 }}>
                {recommendationBullets.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
              <p
                style={{
                  marginTop: 10,
                  marginBottom: 0,
                  color: "var(--color-text-muted)",
                  fontSize: "var(--text-xs)",
                }}
              >
                📊 Impact:{" "}
                {affectedPercentage !== null
                  ? `${affectedPercentage}% of rows affected`
                  : "Impact data unavailable"}
              </p>
            </div>
          )}
        </div>
      )}

      {typeof insights.summary === "string" && insights.summary.trim() ? (
        <div className="dd-card dd-card--accent-border">
          <p className="dd-insights-summary">{insights.summary}</p>
        </div>
      ) : null}

      {insights.key_stats?.length > 0 && (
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

      <DataQualityCard dataQuality={insights.data_quality} />
      <FindingsCard findings={insights.findings} />
      <SuggestedQueries queries={insights.suggested_queries} />
    </div>
  );
}
