import { Link, NavLink } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { Logo } from "./Logo.jsx";

const TABS = [
  { to: ROUTES.EXPLORE, label: "Problems" },
  { to: ROUTES.DATA, label: "Data" },
  { to: ROUTES.QUERY, label: "Ask" },
  { to: ROUTES.INSIGHTS, label: "Summary" },
];

/** The yellow bar: logo, the four tabs once a file is open (a bar at the bottom on phones), and the open file. */
export function TopBar() {
  const { csvData, fileName, qualityReport, fileInputRef } = useDataDoc();
  const problems = qualityReport?.issues.length;

  return (
    <header className={`bar ${csvData ? "bar--file" : ""}`}>
      <Link to={ROUTES.UPLOAD} className="logo">
        <Logo />
        DataDoc AI
      </Link>
      {csvData && (
        <nav className="tabs" aria-label="Pages">
          {TABS.map(({ to, label }) => (
            <NavLink key={to} to={to} className="tab">
              {label}{" "}
              {to === ROUTES.EXPLORE && problems > 0 && <span className="tab-count">{problems}<span className="sr"> found</span></span>}
            </NavLink>
          ))}
        </nav>
      )}
      <div className="bar-file">
        {csvData && (
          <span className="bar-name" title={fileName}>
            <span>{fileName}</span>, {csvData.length.toLocaleString("en-US")} {csvData.length === 1 ? "row" : "rows"}
          </span>
        )}
        <button type="button" className="link" onClick={() => fileInputRef.current?.click()}>
          {csvData ? "Open another" : "Open a CSV"}
        </button>
      </div>
    </header>
  );
}
