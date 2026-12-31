import { useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { TOUR_QUESTIONS } from "../../lib/sampleData.js";

const NEEDED_COLUMNS = ["customer_id", "segment"];

/** Five ready-made questions about the sample data. A step is done once its SQL is in the history. */
export function TourPanel() {
  const {
    isSample,
    tourOpen,
    setTourOpen,
    queryHistory,
    activeQuery,
    setActiveQueryIdx,
    runSql,
    secondTable,
    restoreSampleCustomers,
  } = useDataDoc();
  const [chosen, setChosen] = useState(null); // A blocked step the user clicked, to explain it.

  if (!isSample) return null;
  if (!tourOpen) {
    return (
      <button type="button" className="dd-link-btn dd-tour-reopen" onClick={() => setTourOpen(true)}>
        Show the guided tour
      </button>
    );
  }

  const historyIndex = (step) => queryHistory.findIndex((entry) => entry.sql === step.sql);
  const isDone = (step) => historyIndex(step) !== -1;
  const hasCustomers = secondTable?.name === "customers" && NEEDED_COLUMNS.every((c) => secondTable.columns.includes(c));
  const isBlocked = (step) => step.needsSecondTable && !hasCustomers;

  const doneCount = TOUR_QUESTIONS.filter(isDone).length;
  const current = TOUR_QUESTIONS.find((step) => step.id === chosen && !isDone(step)) ?? TOUR_QUESTIONS.find((step) => !isDone(step));

  const open = (step) => {
    if (isDone(step)) setActiveQueryIdx(historyIndex(step));
    else if (isBlocked(step)) setChosen(step.id);
    else runSql(step.sql, step);
  };

  return (
    <section className="dd-tour" aria-label="Guided tour">
      <div className="dd-tour-head">
        <h2 className="dd-card-title">
          Guided tour{" "}
          <span className="dd-card-title-inline">
            {doneCount} of {TOUR_QUESTIONS.length} done · no AI needed
          </span>
        </h2>
        <button type="button" className="dd-link-btn" onClick={() => setTourOpen(false)}>
          Hide
        </button>
      </div>

      <ol className="dd-tour-steps">
        {TOUR_QUESTIONS.map((step, i) => (
          <li key={step.id}>
            <button
              type="button"
              className={`dd-tour-step ${isDone(step) ? "dd-tour-step--done" : ""} ${activeQuery?.sql === step.sql ? "dd-tour-step--shown" : ""}`}
              aria-current={step === current ? "step" : undefined}
              aria-label={`Step ${i + 1}${isDone(step) ? ", done" : ""}: ${step.question}`}
              title={step.question}
              onClick={() => open(step)}
            >
              {isDone(step) ? "✓" : i + 1}
            </button>
          </li>
        ))}
      </ol>

      {!current && (
        <p className="dd-tour-question">
          That&apos;s the tour. Click a number to see its result again, or write your own SQL below.
        </p>
      )}
      {current && isBlocked(current) && (
        <div className="dd-tour-now">
          <p className="dd-tour-question">
            Step {TOUR_QUESTIONS.indexOf(current) + 1} joins the sample customers table, which isn&apos;t loaded.
            {secondTable && ` Loading it replaces "${secondTable.name}".`}
          </p>
          <button type="button" className="dd-btn-primary" onClick={restoreSampleCustomers}>
            Load customers
          </button>
        </div>
      )}
      {current && !isBlocked(current) && (
        <div className="dd-tour-now">
          <p className="dd-tour-question">
            <span className="dd-tour-count">Step {TOUR_QUESTIONS.indexOf(current) + 1}</span> {current.question}
          </p>
          <button type="button" className="dd-btn-primary" onClick={() => open(current)}>
            Run this step
          </button>
        </div>
      )}
    </section>
  );
}
