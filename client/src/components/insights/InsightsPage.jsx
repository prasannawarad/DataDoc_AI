import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { NOT_SET_UP } from "../../hooks/useGemini.js";
import { SENDS } from "../../lib/aiPayload.js";
import { count, gradeLine } from "../../lib/issueText.js";
import { exportReport } from "../../lib/reportExport.js";
import { AiNotice } from "../common/AiNotice.jsx";
import { Grade } from "../common/Grade.jsx";
import { PenLoader } from "../common/PenLoader.jsx";
import { WhatIsSent } from "../common/WhatIsSent.jsx";
import { AiReport } from "./AiReport.jsx";
import { MarkedList } from "./MarkedList.jsx";
import "../../styles/summary.css";

/** The button for the written summary, with what it sends beside it. */
function AskForSummary() {
  const { insights, insightsLoading, generateInsights, summaryRequest } = useDataDoc();
  const sectionRef = useRef(null);
  const write = () => {
    generateInsights();
    sectionRef.current.focus({ preventScroll: true }); // The button goes away.
  };
  return (
    <section className="sum-ai on-blue" aria-labelledby="ai-title" ref={sectionRef} tabIndex={-1}>
      <h2 id="ai-title">{insights ? "Write a new summary" : "Want it in words?"}</h2>
      {insightsLoading ? (
        <div className="sum-writing" role="status">
          <PenLoader />
          <p>Gemini is writing the summary. This can take up to a minute.</p>
        </div>
      ) : (
        <>
          {!insights && <p>Gemini can describe the file, say what to fix first and suggest questions to ask.</p>}
          <button type="button" className="btn btn--marker" onClick={write}>
            {insights ? "Write it again" : "Write AI summary"}
          </button>
        </>
      )}
      <p className="sum-sends">
        This sends Google Gemini {SENDS.insights}. A second file isn&apos;t sent. Nothing is sent until you press the button.
      </p>
      <WhatIsSent getPayload={() => summaryRequest().payload} />
    </section>
  );
}

/** The result of everything: the grade, what was marked, the AI's words if asked for, and the report to take away. */
export function InsightsPage() {
  const { fileName, csvData, columns, columnTypes, insights, insightsLoading, qualityReport, queryHistory, aiError, aiErrorPage, setOpenIssueId, fileInputRef } =
    useDataDoc();
  const navigate = useNavigate();
  const { issues, summary } = qualityReport;
  const reportRef = useRef(null);
  const seen = useRef(insights);

  // The answer appears above the button that asked for it, so go there if it is out of sight.
  useEffect(() => {
    if (insights && insights !== seen.current) {
      const top = reportRef.current.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.4) reportRef.current.scrollIntoView?.({ block: "start" });
      reportRef.current?.focus({ preventScroll: true });
    }
    seen.current = insights;
  }, [insights]);

  const openIssue = (id) => {
    setOpenIssueId(id);
    navigate(ROUTES.EXPLORE, { state: { openIssue: id } });
  };
  const contents = [
    "the columns",
    "the problems",
    queryHistory.length > 0 && `your ${count(queryHistory.length, "query", "queries")} with the SQL`,
    insights && "the AI summary",
  ].filter(Boolean);
  const download = () => exportReport({ fileName, rowCount: csvData.length, columns, columnTypes, qualityReport, queryHistory, insights });

  return (
    <div className="sum">
      <header className="sum-head">
        <Grade score={summary.score} size="l" draw />
        <div>
          <h1>{summary.total ? `${count(summary.total, "problem")} in ${count(csvData.length, "row")}` : `Nothing to mark in ${count(csvData.length, "row")}`}</h1>
          <p>{summary.total ? `How it's counted: ${gradeLine(summary)}` : gradeLine(summary)}</p>
        </div>
      </header>

      {insights && <AiReport insights={insights} ref={reportRef} />}

      <div className="sum-columns">
        <MarkedList issues={issues} rowCount={csvData.length} advice={insights?.advice ?? []} onOpen={openIssue} />
        <div>
          {!insightsLoading && aiErrorPage === "summary" && (
            <AiNotice message={aiError}>
              {aiError === NOT_SET_UP ? "The grade, the problems and the report don't need it. " : "The rest of this page doesn't need it. Try again below. "}
              <Link to={ROUTES.QUERY}>SQL in Ask</Link> works without AI too.
            </AiNotice>
          )}
          <AskForSummary />
        </div>
      </div>

      <section className="next-step sum-end" aria-label="The report">
        <p>
          <strong>Take it with you.</strong> The report has {contents.slice(0, -1).join(", ")} and {contents.at(-1)}. It is a Markdown text
          file, made in your browser.
        </p>
        <div className="actions">
          <button type="button" className="btn btn--blue" onClick={download}>
            Download the report
          </button>
          <button type="button" className="btn btn--line" onClick={() => fileInputRef.current?.click()}>
            Open another file
          </button>
        </div>
      </section>
    </div>
  );
}
