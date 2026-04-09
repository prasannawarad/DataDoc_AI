export function ResultsTable({ columns, rows, titleRight = null }) {
  return (
    <div className="dd-card">
      <h3 className="dd-card-title">
        Results{" "}
        {titleRight != null && (
          <span className="dd-card-title-inline">({titleRight} rows)</span>
        )}
      </h3>
      <div className="dd-table-scroll dd-table-scroll--results">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 100).map((row, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c}>
                    {typeof row[c] === "number"
                      ? row[c].toLocaleString()
                      : String(row[c] || "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
