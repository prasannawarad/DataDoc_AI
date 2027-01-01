import { forwardRef } from "react";
import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";

/** What the AI wrote. Its advice about single problems is in MarkedList, beside them. */
export const AiReport = forwardRef(function AiReport({ insights: { summary, key_stats, findings, suggested_queries } }, ref) {
  const { setNlQuery, submitQuery } = useDataDoc();
  const navigate = useNavigate();

  const ask = (question) => {
    setNlQuery(question); // So it is in the box if the AI fails.
    submitQuery(question);
    navigate(ROUTES.QUERY);
  };

  return (
    <section className="sum-report" aria-labelledby="report-title" ref={ref} tabIndex={-1}>
      <h2 className="sum-title" id="report-title">In Gemini&apos;s words</h2>
      {summary && <p className="sum-lead">{summary}</p>}
      {key_stats.length > 0 && (
        <dl className="sum-stats">
          {key_stats.map((s, i) => (
            <div key={i}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="sum-two">
        {findings.length > 0 && (
          <div>
            <h3>What stands out</h3>
            <ul className="sum-findings">
              {findings.map((finding, i) => (
                <li key={i}>{finding}</li>
              ))}
            </ul>
          </div>
        )}
        {suggested_queries.length > 0 && (
          <div>
            <h3>Questions worth asking</h3>
            <ul className="sum-questions">
              {suggested_queries.map((question, i) => (
                <li key={i}>
                  <button type="button" onClick={() => ask(question)}>{question}</button>
                </li>
              ))}
            </ul>
            <p className="sum-small">A press sends that question to Gemini, which writes the SQL.</p>
          </div>
        )}
      </div>
      <p className="sum-small">Written by Gemini from a small sample of the file. Check it before you rely on it.</p>
    </section>
  );
});
