import { useEffect, useRef, useState } from "react";
import sample from "../../lib/homeSample.json";
import { count } from "../../lib/issueText.js";
import { useOpenSample } from "./useHome.js";

const CLEAN = {
  duplicates: "Show the sheet without the repeats",
  missing: "Show the sheet without them",
  type_mismatch: "Show the sheet without them",
  outlier: "Show the sheet without them",
};

/** Why a row is marked, what cleaning it does, and the SQL. Beside the row, or at the foot of a phone's screen. */
export function ProblemSlip({ id, problem, place, onClose, onLeave, onClean }) {
  const { kind, title, reason, found, left, sql, before, after } = problem;
  const openSample = useOpenSample();
  const [joined, setJoined] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const slip = ref.current;
    slip.focus({ preventScroll: true });
    const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const row = document.querySelector(".home-lit")?.getBoundingClientRect();
    if (place) slip.scrollIntoView?.({ block: "nearest", behavior });
    else if (row) {
      // On a phone the slip covers the lower part of the screen. Keep the marked row above it.
      const hidden = row.bottom + 60 - slip.getBoundingClientRect().top;
      if (hidden > 0) window.scrollBy({ top: hidden, behavior });
    }
  }, [place]);

  const tally = joined ? after : before;
  const most = before && Math.max(...[...before, ...after].map((r) => r.count));

  return (
    <div ref={ref} className="home-slip on-blue" style={place} role="dialog" aria-label={title} tabIndex={-1}
      onKeyDown={(e) => e.key === "Tab" && setTimeout(() => ref.current && !ref.current.contains(document.activeElement) && onLeave(), 0)}
    >
      <button type="button" className="home-x" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
      </button>
      <h2>{title}</h2>
      <p>{reason}</p>
      {before ? (
        <>
          <ul className="home-tally" key={String(joined)}>
            {tally.map((r) => (
              <li key={r.name} className={r.odd ? "home-odd" : ""}>
                <span>{r.name}</span>
                <i style={{ "--share": r.count / most }} />
                <span>{r.count}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn--marker" onClick={() => setJoined(!joined)}>
            {joined ? "Back to how it was written" : `Join ${before.length} spellings into ${after.length} regions`}
          </button>
        </>
      ) : (
        <>
          <p className="home-counts"><b>{sample.rowCount}</b> rows now <b>{left}</b> without them</p>
          <button type="button" className="btn btn--marker" onClick={onClean}>{CLEAN[kind]}</button>
        </>
      )}
      <details>
        <summary>The SQL that does this</summary>
        <pre tabIndex={0}><code>{sql}</code></pre>
      </details>
      <button type="button" className="link" onClick={() => openSample({ problem: id })}>
        {before ? "Open this in the app" : kind === "duplicates" ? `See all ${found} repeats in the app` : `See the ${count(found, "row")} in the app`}
      </button>
    </div>
  );
}
