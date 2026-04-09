export function FindingsCard({ findings }) {
  if (!findings?.length) return null;

  return (
    <div className="dd-card">
      <h3 className="dd-card-title">Key Findings</h3>
      {findings.map((f, i) => (
        <div
          key={i}
          className="dd-finding"
          style={{
            borderLeft: `3px solid ${
              f.importance === "high"
                ? "var(--danger)"
                : f.importance === "medium"
                  ? "var(--warn)"
                  : "var(--accent)"
            }`,
          }}
        >
          <div className="dd-finding-head">
            <h4 className="dd-finding-title">{f.title}</h4>
            <span
              style={{
                fontSize: 10,
                padding: "2px 8px",
                borderRadius: 4,
                background:
                  f.category === "anomaly"
                    ? "var(--danger)" + "22"
                    : f.category === "trend"
                      ? "var(--accent)" + "22"
                      : "var(--accent2)" + "22",
                color:
                  f.category === "anomaly"
                    ? "var(--danger)"
                    : f.category === "trend"
                      ? "var(--accent)"
                      : "var(--accent2)",
                fontWeight: 700,
                textTransform: "uppercase",
              }}
            >
              {f.category}
            </span>
          </div>
          <p className="dd-finding-body">{f.description}</p>
        </div>
      ))}
    </div>
  );
}
