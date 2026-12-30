import { DataTable } from "../common/DataTable.jsx";

export const MAX_ROWS_SHOWN = 100;

export function ResultsTable({ columns, rows }) {
  const total = rows.length.toLocaleString();
  const count =
    rows.length > MAX_ROWS_SHOWN ? `first ${MAX_ROWS_SHOWN} of ${total} rows` : `${total} row${rows.length === 1 ? "" : "s"}`;
  return (
    <div className="dd-card">
      <h3 className="dd-card-title">
        Results{" "}
        <span className="dd-card-title-inline" role="status">
          ({count})
        </span>
      </h3>
      {rows.length ? (
        <DataTable columns={columns} rows={rows.slice(0, MAX_ROWS_SHOWN)} label="Query results" />
      ) : (
        <p className="dd-page-desc">The query ran, but no rows match.</p>
      )}
    </div>
  );
}
