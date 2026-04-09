export function DataQualityCard({ dataQuality }) {
  if (!dataQuality) return null;

  const scoreColor =
    dataQuality.score >= 7 ? "var(--accent)" : dataQuality.score >= 5 ? "var(--warn)" : "var(--danger)";
  const barColor = scoreColor;

  return (
    <div className="dd-card">
      <div className="dd-dq-header">
        <h3 className="dd-card-title" style={{ marginBottom: 0 }}>
          Data Quality
        </h3>
        <div
          style={{
            fontSize: 14,
            fontWeight: 800,
            fontFamily: "'JetBrains Mono', monospace",
            color: scoreColor,
          }}
        >
          {dataQuality.score}/10
        </div>
      </div>
      <div className="dd-dq-bar-bg">
        <div
          className="dd-dq-bar-fill"
          style={{
            width: `${dataQuality.score * 10}%`,
            background: barColor,
          }}
        />
      </div>
      {dataQuality.issues?.map((issue, i) => (
        <div key={i} className="dd-dq-issue">
          {issue}
        </div>
      ))}
    </div>
  );
}
