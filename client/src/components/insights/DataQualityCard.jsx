import { Link } from "react-router-dom";
import { ROUTES } from "../../constants.js";

/** The app's own quality report, so it shows with or without the AI. */
export function DataQualityCard({ qualityReport }) {
  if (!qualityReport) return null;

  const { score, issues } = qualityReport;
  const color = score >= 80 ? "var(--accent)" : score >= 50 ? "var(--warn)" : "var(--danger)";

  return (
    <div className="dd-card">
      <div className="dd-dq-header">
        <h2 className="dd-card-title" style={{ marginBottom: 0 }}>
          Data Quality
        </h2>
        <div className="dd-dq-score" style={{ color }}>
          {score}/100
        </div>
      </div>
      <div className="dd-dq-bar-bg">
        <div className="dd-dq-bar-fill" style={{ width: `${score}%`, background: color }} />
      </div>
      {issues.length === 0 && <p>No problems found.</p>}
      {issues.map((issue) => (
        <p key={issue.id} className="dd-dq-issue">
          {issue.description}
        </p>
      ))}
      <p className="dd-dq-foot">
        Checked in your browser, without AI. <Link to={ROUTES.EXPLORE}>See the rows and cleaned results in Problems</Link>
      </p>
    </div>
  );
}
