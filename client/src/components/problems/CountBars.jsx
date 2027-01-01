import { isMissing, showValue } from "../../lib/values.js";

const MAX_BARS = 10;

/** Rows per spelling, as bars. The first column holds the values, the second the counts. The marked ones are red. */
export function CountBars({ view }) {
  const [name, amount] = view.columns;
  const odd = new Set(view.marks.map((m) => m.row));
  // The odd spellings are the point, so they stay when there are too many bars.
  const order = view.rows.map((_, i) => i).sort((a, b) => odd.has(b) - odd.has(a) || a - b).slice(0, MAX_BARS).sort((a, b) => a - b);
  const most = Math.max(...order.map((i) => view.rows[i][amount]));
  return (
    // The table below says the same, so screen readers skip this.
    <div className="bars" aria-hidden="true">
      {order.map((i) => {
        const row = view.rows[i];
        return (
          <div key={i} className={odd.has(i) ? "bars-odd" : ""}>
            <span className="bars-name">{isMissing(row[name]) ? "(blank)" : showValue(view.names?.[i] ?? row[name])}</span>
            <span className="bars-bar" style={{ "--share": row[amount] / most }}>
              <i />
              {row[amount].toLocaleString("en-US")}
            </span>
          </div>
        );
      })}
    </div>
  );
}
