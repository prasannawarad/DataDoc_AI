import { useDataDoc } from "../../context/DataDocContext.jsx";
import { formatNumber, showValue } from "../../lib/values.js";

const ROLE_LABELS = {
  primary_key: "Primary key",
  identifier: "ID",
  date: "Date",
  currency: "Money",
  measure: "Number",
  categorical: "Category",
  free_text: "Free text",
  empty: "Empty",
};

function TopValues({ profile, rowCount }) {
  // For a column of unique IDs the "top" values all appear once or twice, which says nothing.
  if (profile.topValues[0]?.count < 3) return <p className="dd-profile-line">e.g. {profile.topValues[0].value}</p>;
  return (
    <ul className="dd-profile-top">
      {profile.topValues.slice(0, 3).map(({ value, count }) => (
        <li key={value} style={{ "--share": `${(count / rowCount) * 100}%` }}>
          <span>{showValue(value)}</span>
          <span>{count.toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}

export function ColumnProfileCards() {
  const { columnProfile, csvData } = useDataDoc();

  return (
    <section className="dd-card">
      <h2 className="dd-card-title">
        Columns <span className="dd-card-title-inline">what each one looks like, and why</span>
      </h2>
      <div className="dd-profile-grid">
        {columnProfile.map((p) => (
          <article key={p.column} className="dd-profile">
            <div className="dd-profile-head">
              <h3 className="dd-profile-name" title={p.column}>{p.column}</h3>
              <span className={`dd-role dd-role--${p.role}`}>{ROLE_LABELS[p.role]}</span>
            </div>
            <p className="dd-profile-reason">{p.reason}</p>
            {typeof p.min === "number" && (
              <p className="dd-profile-line">
                {formatNumber(p.min)} to {formatNumber(p.max)}
              </p>
            )}
            {p.topValues.length > 0 && <TopValues profile={p} rowCount={csvData.length} />}
            <p className="dd-profile-foot">
              <span>{p.distinctCount.toLocaleString()} distinct</span>
              <span className={p.missingCount ? "dd-profile-missing" : ""}>
                {p.missingCount ? `${p.missingPct}% missing` : "none missing"}
              </span>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
