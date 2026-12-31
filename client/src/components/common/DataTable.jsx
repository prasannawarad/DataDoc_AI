import { formatNumber, isMissing, showValue } from "../../lib/values.js";

const MAX_CELL = 200;

function Cell({ value, column }) {
  if (isMissing(value)) return <span className="dd-null">null</span>;
  if (typeof value === "number") return <span title={String(value)}>{formatNumber(value, column)}</span>;
  return showValue(value).slice(0, MAX_CELL);
}

/** A table that scrolls inside its own box. sourceColumns: see executeQuery(). Focusable, so the arrow keys can scroll it. */
export function DataTable({ columns, rows, label, sourceColumns = {} }) {
  return (
    <div className="dd-table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c}>
                  <Cell value={row[c]} column={sourceColumns[c] ?? c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
