import { useDataDoc } from "../../context/DataDocContext.jsx";

export function QueryHistory() {
  const { queryHistory, activeQueryIdx, setActiveQueryIdx } = useDataDoc();

  if (queryHistory.length === 0) return null;

  return (
    <div className="dd-query-sidebar">
      <h2 className="dd-sidebar-title">History</h2>
      {queryHistory.map((q, i) => (
        <button
          key={q.id}
          type="button"
          className="dd-history-item nav-item"
          aria-current={activeQueryIdx === i ? "true" : undefined}
          onClick={() => setActiveQueryIdx(i)}
          style={{
            background: activeQueryIdx === i ? "var(--surface3)" : "transparent",
            borderColor: activeQueryIdx === i ? "var(--accent)" : "transparent",
          }}
        >
          <div className="dd-history-q">{q.question}</div>
          <div className="dd-history-meta">
            {q.timestamp} · {q.result.rows.length.toLocaleString()} rows
          </div>
        </button>
      ))}
    </div>
  );
}
