import { useMemo, useRef, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { SEVERITIES } from "../../lib/issueText.js";
import { HowItWasRead } from "../common/HowItWasRead.jsx";
import { NothingToMark } from "./NothingToMark.jsx";
import { OpenProblem } from "./OpenProblem.jsx";
import { ProblemList } from "./ProblemList.jsx";
import "../../styles/problems.css";

/** What is wrong with the file: the grade and the list on the left, the opened problem on the right. */
export function ProblemsPage() {
  const { csvData, columns, rowLines, columnProfile, qualityReport, openIssueId, setOpenIssueId } = useDataDoc();
  const { issues, summary } = qualityReport;
  const [severity, setSeverity] = useState("all");
  const cameByNext = useRef(false);
  const table = useMemo(() => ({ rows: csvData, columns, rowLines }), [csvData, columns, rowLines]);

  if (!summary.total) {
    return (
      <>
        <HowItWasRead />
        <NothingToMark table={table} notes={issues} />
      </>
    );
  }

  const position = Math.max(0, issues.findIndex((i) => i.id === openIssueId));
  const issue = issues[position];
  // A mark on another page can open a problem the filter hides.
  const filter = severity === "all" || severity === issue.severity ? severity : "all";

  const open = (id, byNext = false) => {
    cameByNext.current = byNext;
    setOpenIssueId(id);
    if (!byNext) window.scrollTo(0, 0); // OpenProblem goes to its own top: on a phone that is under the list.
  };
  const chooseFilter = (value) => {
    setSeverity(value);
    if (value !== "all" && issue.severity !== value) open(issues.find((i) => i.severity === value).id);
  };

  return (
    <div className="pb">
      <ProblemList
        issues={issues}
        summary={summary}
        rowCount={csvData.length}
        severities={SEVERITIES.filter((s) => summary[s])}
        filter={filter}
        onFilter={chooseFilter}
        openId={issue.id}
        onOpen={open}
      />
      <div className="pb-work">
        <HowItWasRead />
        <OpenProblem
          key={issue.id}
          issue={issue}
          table={table}
          columnProfile={columnProfile}
          position={position + 1}
          total={summary.total}
          focusTitle={cameByNext.current}
          nextLabel={issues[position + 1]?.severity === "info" ? "Next: good to know" : "Next problem"}
          onNext={issues[position + 1] && (() => open(issues[position + 1].id, true))}
        />
      </div>
    </div>
  );
}
