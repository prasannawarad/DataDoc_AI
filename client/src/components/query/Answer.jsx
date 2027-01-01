import { useMemo, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { asFigures, chartPlace, whyNothing } from "../../lib/answerView.js";
import { readable } from "../../lib/chart.js";
import { count } from "../../lib/issueText.js";
import { formatShort, showValue, sourceOf } from "../../lib/values.js";
import { Chart } from "../common/Chart.jsx";
import { MarkedTable } from "../common/MarkedTable.jsx";
import { SqlBlock } from "../common/SqlBlock.jsx";

const MAX_ROWS = 100;
const FIRST_ROWS = 12; // So the follow-ups and the SQL stay within reach.

function Figures({ figures, sourceColumns }) {
  return (
    <dl className="figures">
      {figures.map(({ column, value }) => (
        <div key={column}>
          <dt>{readable(column)}</dt>
          <dd title={value === null ? undefined : String(value)}>
            {value === null ? <span className="figures-none">nothing to count</span> : typeof value === "number" ? formatShort(value, sourceOf(sourceColumns, column)) : showValue(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Nothing({ sql }) {
  const { runSql } = useDataDoc();
  const look = useMemo(() => whyNothing(sql), [sql]);
  return (
    <div className="ask-nothing">
      <p>
        The query ran, but no row fits its conditions. {look ? "The value may be written differently in the file." : "Try a wider condition in the SQL below."}
      </p>
      {look && (
        <button type="button" className="btn btn--line btn--small" onClick={() => runSql(look.sql, { question: `What is in ${look.column}?`, explanation: "Every value, with its number of rows." })}>
          See every {look.column} in the file
        </button>
      )}
    </div>
  );
}

/** One result: the question, then the answer as figures, a chart with its table, or a table, then ways to go on. */
export function Answer({ entry }) {
  const { refinements, runSql, setNlQuery, queryInputRef } = useDataDoc();
  const { question, sql, explanation, result, chart_type, chart_config, byAi, follows } = entry;
  const { rows, columns, sourceColumns } = result;
  const [wantsChart, setWantsChart] = useState(false);
  const isOwnSql = question === sql;
  const figures = useMemo(() => asFigures(result), [result]);
  const place = useMemo(() => chartPlace(entry), [entry]);
  const top = useMemo(() => rows.slice(0, MAX_ROWS), [rows]);
  const chart = <Chart data={result} type={chart_type} config={chart_config} />;

  return (
    <>
      <h2 className="ask-question" id="answer-title">{isOwnSql ? "What your SQL found" : question}</h2>
      {(follows || explanation) && (
        <p className="ask-explained">
          {follows && <>A follow-up to “{follows}” </>}
          {explanation}
        </p>
      )}
      <p className="ask-count" role="status">{rows.length ? count(rows.length, "row") : "No rows"}</p>

      {figures ? (
        <Figures figures={figures} sourceColumns={sourceColumns} />
      ) : rows.length === 0 ? (
        <Nothing sql={sql} />
      ) : (
        <div className={place === "beside" ? "ask-pair" : ""}>
          {place === "beside" && chart}
          <div className="ask-table">
            <MarkedTable
              columns={columns}
              rows={top}
              sourceColumns={sourceColumns}
              total={rows.length}
              firstRows={FIRST_ROWS}
              blankText="(blank)"
              tone="answer"
              label="Query results"
            />
          </div>
          {place === "on demand" && (wantsChart ? chart : (
            <button type="button" className="btn btn--line btn--small ask-draw" onClick={() => setWantsChart(true)}>
              Draw {readable(chart_config.y_column).toLowerCase()} by {readable(chart_config.x_column).toLowerCase()}
            </button>
          ))}
        </div>
      )}

      {refinements.length > 0 && (
        <div className="ask-chips" role="group" aria-labelledby="chips-title">
          <h3 id="chips-title">Now try</h3>
          {refinements.map((chip) => (
            <button key={chip.label} type="button" onClick={() => runSql(chip.sql, { question: chip.label, follows: follows || (isOwnSql ? "your SQL" : question) })}>
              {chip.label}
            </button>
          ))}
        </div>
      )}

      <SqlBlock
        as="h3"
        sql={sql}
        title={byAi ? "Gemini wrote this SQL, and your browser ran it. Check that it asks what you meant." : "The SQL that ran, in your browser"}
        editLabel="Edit it"
        onEdit={() => {
          setNlQuery(sql);
          queryInputRef.current?.focus();
        }}
      />
    </>
  );
}
