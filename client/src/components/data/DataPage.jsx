import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { count } from "../../lib/issueText.js";
import { linesName, marksFor, MAX_ROWS } from "../../lib/issueView.js";
import { showValue } from "../../lib/values.js";
import { HowItWasRead } from "../common/HowItWasRead.jsx";
import { MarkedTable } from "../common/MarkedTable.jsx";
import { NextStep } from "../common/NextStep.jsx";
import { Averages } from "./Averages.jsx";
import { Columns } from "./Columns.jsx";
import { SecondFile } from "./SecondFile.jsx";
import "../../styles/data.css";

/** The file itself: the sheet with its marks, what each column holds, averages, and a second file to join. */
export function DataPage() {
  const { csvData, rowLines, columns, qualityReport, setOpenIssueId, runSql } = useDataDoc();
  const navigate = useNavigate();
  const { rows, marks } = useMemo(() => {
    const rows = csvData.slice(0, MAX_ROWS);
    return { rows, marks: marksFor(qualityReport.issues, { rows, columns, rowLines }) };
  }, [csvData, columns, rowLines, qualityReport]);
  const hasProblems = qualityReport.summary.total > 0;
  const hasSpaceMarks = useMemo(() => rows.some((r) => columns.some((c) => showValue(r[c]) !== r[c] && showValue(r[c]).includes("␣"))), [rows, columns]);

  const openIssue = (id) => {
    setOpenIssueId(id);
    navigate(ROUTES.EXPLORE, { state: { openIssue: id } });
  };
  /** Runs the query and opens its result. If it fails, the error strip shows on this page. */
  const runAndShow = (sql, details) => {
    if (runSql(sql, details)) navigate(ROUTES.QUERY);
  };

  return (
    <>
      <HowItWasRead always />
      <div className="data-head">
        <h1>
          {count(csvData.length, "row")}, {count(columns.length, "column")}
        </h1>
        <p>
          {marks.length
            ? "Your file as it was read, with the problems marked. Press a mark to open its problem."
            : hasProblems
              ? "Your file as it was read. There is nothing to mark in the rows shown here. The Problems page has the rows that need a look."
              : "Your file as it was read. Nothing in it needed a mark."}
          {hasSpaceMarks && " ␣ is a space at the start or end that you can't normally see."}
        </p>
      </div>
      <MarkedTable
        columns={columns}
        rows={rows}
        numbers={rowLines}
        numbersLabel={linesName(rowLines)}
        total={csvData.length}
        marks={marks}
        onMark={(mark) => openIssue(mark.issueId)}
        firstRows={12}
        label="Rows from your file"
      />
      <div className="data-rest">
        <Columns onOpenIssue={openIssue} />
        <Averages onRunQuery={runAndShow} onOpenIssue={openIssue} />
        <SecondFile onRunQuery={runAndShow} />
        <NextStep to={ROUTES.QUERY} label="Now ask a question">
          You know what is in the file. Ask it something, in plain English or in SQL.
        </NextStep>
      </div>
    </>
  );
}
