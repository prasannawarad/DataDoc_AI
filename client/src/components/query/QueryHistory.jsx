import { useDataDoc } from "../../context/DataDocContext.jsx";

export function QueryHistory() {
  const { queryHistory, activeQueryIdx, setActiveQueryIdx } = useDataDoc();

  if (queryHistory.length === 0) return null;

  return (
    <div className="dd-query-sidebar">
      <h4 className="dd-sidebar-title">History</h4>
      {queryHistory.map((q, i) => (
        <button
          key={q.id}
          type="button"
          className="dd-history-item nav-item"
          onClick={() => setActiveQueryIdx(i)}
          style={{
            background: activeQueryIdx === i ? "var(--surface3)" : "transparent",
            borderColor: activeQueryIdx === i ? "var(--accent)" : "transparent",
          }}
        >
          <div className="dd-history-q">{q.question}</div>
          <div className="dd-history-meta">
            {q.timestamp} · {q.result.rows.length} rows
          </div>
        </button>
      ))}
    </div>
  );
}
