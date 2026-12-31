import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { linesName, marksFor, MAX_ROWS } from "../../lib/issueView.js";
import { HowItWasRead } from "../common/HowItWasRead.jsx";
import { MarkedTable } from "../common/MarkedTable.jsx";
import { ColumnProfileCards } from "./ColumnProfileCards.jsx";
import { PreviewChart } from "./PreviewChart.jsx";
import { SecondTablePanel } from "./SecondTablePanel.jsx";
import { StatsGrid } from "./StatsGrid.jsx";

/** PLACEHOLDER: everything works, the design is still to come. The whole sheet, the columns and the second file. */
export function DataPage() {
  const { csvData, rowLines, columns, qualityReport, setOpenIssueId, runSql } = useDataDoc();
  const navigate = useNavigate();
  const top = { rows: csvData.slice(0, MAX_ROWS), columns, rowLines };

  /** Runs the query and opens its result. If it fails, the error banner shows on this page. */
  const runAndShow = (sql, details) => {
    if (runSql(sql, details)) navigate(ROUTES.QUERY);
  };

  return (
    <>
      <div className="legacy">
        <h1 className="dd-page-title">The whole sheet</h1>
        <HowItWasRead always />
      </div>
      <MarkedTable
        columns={columns}
        rows={top.rows}
        numbers={rowLines}
        numbersLabel={linesName(rowLines)}
        total={csvData.length}
        marks={marksFor(qualityReport.issues, top)}
        onMark={(mark) => {
          setOpenIssueId(mark.issueId);
          navigate(ROUTES.EXPLORE);
        }}
        firstRows={12}
        label="Rows from your file"
      />
      <div className="legacy">
        <ColumnProfileCards />
        <SecondTablePanel onRunQuery={runAndShow} />
        <StatsGrid />
        <PreviewChart />
      </div>
    </>
  );
}
