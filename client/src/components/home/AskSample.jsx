import { useEffect, useState } from "react";
import { ROUTES } from "../../constants.js";
import { buildDataset, tableNameFromFile } from "../../lib/dataset.js";
import { marksFor } from "../../lib/issueView.js";
import { getSampleCustomersCsv, getSampleOrdersCsv, SAMPLE_CUSTOMERS_FILE_NAME, SAMPLE_FILE_NAME, TOUR_QUESTIONS } from "../../lib/sampleData.js";
import { executeQuery } from "../../lib/sqlEngine.js";
import { formatNumber } from "../../lib/values.js";
import { MarkedTable } from "../common/MarkedTable.jsx";
import { useOpenSample } from "./useHome.js";

const QUESTIONS = ["monthly", "segments", "outliers"].map((id) => TOUR_QUESTIONS.find((q) => q.id === id));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

let tables; // Made after the page has painted once.
function ask(question) {
  tables ??= {
    orders: buildDataset(getSampleOrdersCsv(), SAMPLE_FILE_NAME),
    customers: buildDataset(getSampleCustomersCsv(), SAMPLE_CUSTOMERS_FILE_NAME, tableNameFromFile(SAMPLE_CUSTOMERS_FILE_NAME)),
  };
  const { orders, customers } = tables;
  const start = performance.now();
  const result = executeQuery(orders.rows, orders.columns, question.sql, { tables: { [customers.name]: customers } });
  const took = performance.now() - start;
  const outliers = orders.qualityReport.issues.filter((i) => i.issue === "outlier");
  const marks = question.chart_type === "table" ? marksFor(outliers, { ...result, rowLines: [] }) : [];
  return { question, ...result, marks, took };
}

function Months({ rows, y }) {
  const values = rows.map((r) => r[y]);
  const most = Math.max(...values);
  return (
    <ol className="home-months">
      {rows.map((r, i) => {
        const name = MONTHS[Number(r.month.slice(5, 7)) - 1];
        const isMost = r[y] === most;
        return (
          <li key={r.month} title={`${name}: ${formatNumber(r[y])}`}>
            <span className={isMost ? "" : "sr"}>{formatNumber(r[y])}</span>
            <i style={{ "--share": r[y] / most, animationDelay: `${i * 0.03}s` }} />
            <span aria-hidden="true">{name[0]}</span>
            <span className="sr">{name}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Bars({ rows, x, y }) {
  const most = Math.max(...rows.map((r) => r[y]));
  return (
    <ul className="home-bars">
      {rows.map((r, i) => (
        <li key={r[x]}>
          <span>{r[x]}</span>
          <div><i style={{ "--share": r[y] / most, animationDelay: `${i * 0.06}s` }} /><b>{formatNumber(r[y])}</b></div>
        </li>
      ))}
    </ul>
  );
}

function Answer({ answer }) {
  const { question, rows, columns, marks, took } = answer;
  const { x_column: x, y_column: y } = question.chart_config;
  return (
    <>
      <h3>{question.question}</h3>
      <p>{question.explanation}</p>
      <div className="home-result">
        {question.chart_type === "line" && <Months rows={rows} y={y} />}
        {question.chart_type === "bar" && <Bars rows={rows} x={x} y={y} />}
        {question.chart_type === "table" && <MarkedTable columns={columns} rows={rows} marks={marks} focusColumn="revenue" label={question.question} />}
      </div>
      <details className="home-sql">
        <summary>See the SQL. It ran in this browser, in {took < 1 ? "under 1" : Math.round(took)} ms</summary>
        <pre tabIndex={0}><code>{question.sql}</code></pre>
      </details>
    </>
  );
}

/** Three of the tour's questions. Unlike the sheet above, these run when asked. */
export function AskSample() {
  const [answer, setAnswer] = useState(null);
  const [hasAsked, setHasAsked] = useState(false); // The first answer comes by itself, so it isn't announced.
  const openSample = useOpenSample();

  useEffect(() => setAnswer(ask(QUESTIONS[0])), []);

  return (
    <section className="home-section home-ask on-blue" aria-labelledby="home-ask">
      <div>
        <h2 id="home-ask">Then ask it something</h2>
        <ul className="home-questions">
          {QUESTIONS.map((q) => (
            <li key={q.id}>
              <button type="button" aria-pressed={answer?.question === q} onClick={() => {
                setHasAsked(true);
                setAnswer(ask(q));
              }}>{q.question}</button>
            </li>
          ))}
        </ul>
        <p>These run without AI. In the app you write SQL, or ask in plain English and Google Gemini writes the SQL.</p>
        <button type="button" className="link" onClick={() => openSample({ page: ROUTES.QUERY })}>Ask your own question</button>
      </div>
      <div className="home-answer" role="region" aria-label="Answer" aria-live={hasAsked ? "polite" : "off"}>
        {answer && <Answer key={answer.question.id} answer={answer} />}
      </div>
    </section>
  );
}
