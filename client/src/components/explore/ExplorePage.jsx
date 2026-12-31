import { Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";
import { DataTable } from "../common/DataTable.jsx";
import { ColumnProfileCards } from "./ColumnProfileCards.jsx";
import DataQualityHub from "./DataQualityHub.jsx";
import { FileNotes } from "./FileNotes.jsx";
import { PreviewChart } from "./PreviewChart.jsx";
import { SecondTablePanel } from "./SecondTablePanel.jsx";
import { SplitBy } from "./SplitBy.jsx";
import { StatsGrid } from "./StatsGrid.jsx";

const PREVIEW_ROWS = 100;

export function ExplorePage() {
  const { csvData, columns, qualityReport, notes, file, delimiter, splitFileBy, readingFile, clearCsvAndGoUpload, runSql } = useDataDoc();
  const navigate = useNavigate();

  /** Runs the query and opens its result. If it fails, the error banner shows on this page. */
  const runAndShow = (sql, details) => {
    if (runSql(sql, details)) navigate(ROUTES.QUERY);
  };

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header dd-page-header--split">
        <div>
          <h1 className="dd-page-title">Explore</h1>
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

      {file && (
        <div className="dd-preview-controls">
          <SplitBy delimiter={delimiter} onChange={splitFileBy} disabled={Boolean(readingFile)} />
          <span role="status">{readingFile && "Reading the file again..."}</span>
        </div>
      )}
      <FileNotes notes={notes} />
      {/* Another delimiter means other columns, so nothing below keeps its choices. */}
      <Fragment key={delimiter}>
        <DataQualityHub qualityReport={qualityReport} onRunQuery={runAndShow} />
        <ColumnProfileCards />
        <SecondTablePanel onRunQuery={runAndShow} />
        <StatsGrid />
        <PreviewChart />

        <section className="dd-card">
          <h2 className="dd-card-title">
            Rows{" "}
            <span className="dd-card-title-inline">
              {csvData.length > PREVIEW_ROWS ? `first ${PREVIEW_ROWS} of ${csvData.length.toLocaleString()}` : csvData.length}
            </span>
          </h2>
          <DataTable columns={columns} rows={csvData.slice(0, PREVIEW_ROWS)} label="Rows from your file" />
        </section>
      </Fragment>
    </div>
  );
}
