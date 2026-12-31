import { useEffect, useRef } from "react";
import { count, gradeLine, issueSize, plainIssue, SEVERITY_LABELS } from "../../lib/issueText.js";
import { Grade } from "../common/Grade.jsx";
import { Ink } from "../common/Ink.jsx";

const ICON = { width: 30, height: 20 };
// These two are drawn below the text, so as icons they need the box to end higher.
const iconHeight = (mark) => (mark === "caps" || mark === "wavy" || mark === "under" ? 8 : ICON.height);

/** The margin: the grade, a filter by importance, and one button per problem. */
export function ProblemList({ issues, summary, rowCount, severities, filter, onFilter, openId, onOpen }) {
  const listRef = useRef(null);
  const shown = filter === "all" ? issues : issues.filter((i) => i.severity === filter);

  // The list scrolls by itself (sideways on phones), so keep the open problem in it on screen.
  useEffect(() => {
    const list = listRef.current;
    const item = list.querySelector("[aria-current]")?.parentElement;
    if (!item) return;
    if (list.scrollWidth > list.clientWidth) list.scrollLeft = item.offsetLeft - list.offsetLeft - 16;
    const margin = list.parentElement;
    if (margin.scrollHeight > margin.clientHeight) {
      if (item.offsetTop < margin.scrollTop || item.offsetTop + item.offsetHeight > margin.scrollTop + margin.clientHeight) margin.scrollTop = item.offsetTop - 60;
    }
  }, [openId, filter]);

  return (
    <aside className="pb-margin" aria-label="Problems in this file">
      <div className="pb-score">
        <Grade score={summary.score} draw />
        <p>
          <strong>{count(issues.length, "problem")} found</strong>
          <span className="pb-advice">{issues.length > 1 ? "Take them one at a time, the most important first. " : "Have a look at its rows. "}</span>
          Your file is never changed.
        </p>
      </div>
      <p className="pb-counted">How it adds up: {gradeLine(summary)}</p>
      {severities.length > 1 && (
        <div className="pb-filter" role="group" aria-label="Filter by importance">
          {["all", ...severities].map((s) => (
            <button key={s} type="button" aria-pressed={filter === s} onClick={() => onFilter(s)}>
              {s === "all" ? `All ${issues.length}` : `${SEVERITY_LABELS[s]} ${summary[s]}`}
            </button>
          ))}
        </div>
      )}
      <ul className="pb-list" ref={listRef}>
        {shown.map((issue, i) => {
          const { title, mark } = plainIssue(issue);
          return (
            <li key={issue.id}>
              <button type="button" aria-current={issue.id === openId ? "true" : undefined} onClick={() => onOpen(issue.id)}>
                <span className="pb-icon">
                  <Ink type={mark} width={ICON.width} height={iconHeight(mark)} seed={i + 9} inline />
                </span>
                <span>
                  <span className="pb-title">{title}</span>
                  <small>{issueSize(issue, rowCount)}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
