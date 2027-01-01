import { Link } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { issueSize, plainIssue } from "../../lib/issueText.js";
import { Ink } from "../common/Ink.jsx";

const LOW_MARKS = new Set(["caps", "wavy", "under"]); // Drawn below the text, so they need a lower box.

/** Every problem, each a button that opens it, with the AI's advice under it when there is some. */
export function MarkedList({ issues, rowCount, advice, onOpen }) {
  return (
    <section aria-labelledby="marked-title">
      <h2 className="sum-title" id="marked-title">{issues.length && issues.every((i) => i.severity === "info") ? "Good to know" : "Problems found"}</h2>
      {issues.length === 0 && (
        <p className="sum-none">
          Blanks, repeats, odd numbers, mixed spellings: none found. <Link to={ROUTES.EXPLORE}>See everything that was checked</Link>
        </p>
      )}
      <ol className="sum-list">
        {issues.map((issue, i) => {
          const { title, mark } = plainIssue(issue);
          const help = advice.find((a) => a.issue.id === issue.id);
          return (
            <li key={issue.id}>
              <button type="button" className={issue.severity === "info" ? "sum-info" : ""} onClick={() => onOpen(issue.id)}>
                <Ink type={mark} width={32} height={LOW_MARKS.has(mark) ? 8 : 20} seed={i + 9} inline />
                <span className="sum-name">{title}</span>
                <small>{issueSize(issue, rowCount)}</small>
              </button>
              {help && (
                <div className="sum-advice">
                  <h3>Gemini&apos;s advice</h3>
                  {help.explanation && <p>{help.explanation}</p>}
                  {help.steps.length > 0 && (
                    <ol>
                      {help.steps.map((step, j) => (
                        <li key={j}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
