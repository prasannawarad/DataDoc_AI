import { useNavigate } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";
import { DataTable } from "../common/DataTable.jsx";
import { ColumnProfileCards } from "./ColumnProfileCards.jsx";
import DataQualityHub from "./DataQualityHub.jsx";
import { PreviewChart } from "./PreviewChart.jsx";
import { SecondTablePanel } from "./SecondTablePanel.jsx";
import { StatsGrid } from "./StatsGrid.jsx";

const PREVIEW_ROWS = 100;

export function ExplorePage() {
  const { csvData, columns, qualityReport, clearCsvAndGoUpload, runSql } = useDataDoc();
  const navigate = useNavigate();

  /** Runs the query and opens its result. If it fails, the error banner shows on this page. */
  const runAndShow = (sql, details) => {
    if (runSql(sql, details)) navigate(ROUTES.QUERY);
  };

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header dd-page-header--split">
        <div>
          <h2 className="dd-page-title">Explore</h2>
          <p className="dd-page-desc">
            {columns.length} columns · {csvData.length.toLocaleString()} rows
          </p>
        </div>
        <button
          type="button"
          className="dd-btn-quiet"
          onClick={() => {
            clearCsvAndGoUpload();
            navigate(ROUTES.UPLOAD);
          }}
        >
          Open another file
        </button>
      </div>

      <DataQualityHub qualityReport={qualityReport} onRunQuery={runAndShow} />
      <ColumnProfileCards />
      <SecondTablePanel onRunQuery={runAndShow} />
      <StatsGrid />
      <PreviewChart />

      <section className="dd-card">
        <h3 className="dd-card-title">
          Rows{" "}
          <span className="dd-card-title-inline">
            {csvData.length > PREVIEW_ROWS ? `first ${PREVIEW_ROWS} of ${csvData.length.toLocaleString()}` : csvData.length}
          </span>
        </h3>
        <DataTable columns={columns} rows={csvData.slice(0, PREVIEW_ROWS)} label="Rows from your file" />
      </section>
    </div>
  );
}
