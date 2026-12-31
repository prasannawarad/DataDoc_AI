import { NavLink, Link } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";

export function Navbar() {
  const {
    csvData,
    columns,
    fileName,
  } = useDataDoc();

  return (
    <header className="dd-nav">
      <div className="dd-nav-inner">
        <Link
          to={ROUTES.UPLOAD}
          className="dd-nav-left"
          style={{ textDecoration: "none", color: "inherit" }}
        >
          <div className="dd-logo-box">
            <span className="dd-logo-box-icon" aria-hidden="true">◆</span>
          </div>
          <span className="dd-logo-text">
            DataDoc<span style={{ color: "var(--accent)" }}>AI</span>
          </span>
        </Link>

        {csvData && (
          <nav className="dd-nav-tabs" aria-label="Pages">
            {[
              { to: ROUTES.EXPLORE, label: "Explore", icon: "◫" },
              { to: ROUTES.QUERY, label: "Query", icon: "⌘" },
              { to: ROUTES.INSIGHTS, label: "Insights", icon: "◈" },
            ].map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                className="dd-nav-tab nav-item"
                style={({ isActive }) => ({
                  color: isActive ? "var(--accent)" : "var(--text)",
                  borderBottom: isActive ? "2px solid var(--accent)" : "2px solid transparent",
                })}
              >
                <span className="dd-nav-tab-icon" aria-hidden="true">{tab.icon}</span>
                {tab.label}
              </NavLink>
            ))}
          </nav>
        )}

        <div className="dd-nav-right">
          {fileName && (
            <div className="dd-file-chip">
              <span className="dd-file-chip-icon" aria-hidden="true">📄</span>
              <span className="dd-file-chip-name" title={fileName}>{fileName}</span>
              <span className="dd-file-chip-meta">
                {csvData ? `${csvData.length.toLocaleString()} rows` : ""}
              </span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
