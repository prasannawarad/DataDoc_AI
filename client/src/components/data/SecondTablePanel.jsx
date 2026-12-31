import { useRef } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { FileNotes } from "../common/FileNotes.jsx";
import { SplitBy } from "../common/SplitBy.jsx";

function JoinSuggestion({ join, rowCount, tableName, onRun }) {
  return (
    <li className="dd-join">
      <div className="dd-join-main">
        <p className="dd-join-keys">
          data.{join.leftColumn} = {tableName}.{join.rightColumn}
        </p>
        <div className="dd-join-bar" aria-hidden="true">
          <span style={{ width: `${join.overlapPct}%` }} />
        </div>
        <p className="dd-join-facts">
          {join.overlapPct}% of your rows find a match · {join.cardinality} · {rowCount.toLocaleString()} rows become{" "}
          {join.joinedRows.toLocaleString()}
        </p>
        {join.warning && <p className="dd-join-warning">{join.warning}</p>}
      </div>
      <button type="button" className="dd-btn-quiet" onClick={() => onRun(join)}>
        Run join
      </button>
    </li>
  );
}

/** Add a second CSV and pick from the suggested ways to join it. */
export function SecondTablePanel({ onRunQuery }) {
  const { csvData, secondTable, readingSecond, addSecondTable, clearSecondTable, joinSuggestions } = useDataDoc();
  const inputRef = useRef(null);

  const runJoin = (join) =>
    onRunQuery(join.sql, {
      question: `Join ${secondTable.name} on ${join.leftColumn}`,
      explanation: `Rows without a match are left out. ${join.warning ?? ""}`.trim(),
    });

  return (
    <section className="dd-card">
      <div className="dd-panel-head">
        <div>
          <h2 className="dd-card-title">Second table</h2>
          <p>
            {readingSecond ? (
              <span role="status">Reading the file...</span>
            ) : secondTable ? (
              <>
                <strong className="dd-strong">{secondTable.fileName}</strong> · {secondTable.rows.length.toLocaleString()} rows ·
                called <code>{secondTable.name}</code> in SQL
              </>
            ) : (
              "Add another CSV to join it to this one."
            )}
          </p>
        </div>
        <div className="dd-page-actions">
          <button type="button" className="dd-btn-quiet" onClick={() => inputRef.current?.click()}>
            {secondTable ? "Replace" : "Add CSV"}
          </button>
          {secondTable && (
            <button type="button" className="dd-btn-quiet" onClick={clearSecondTable}>
              Remove
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.tsv,.txt"
          aria-label="Second CSV file"
          hidden
          onChange={(e) => {
            addSecondTable(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {secondTable && (
        <>
          <p className="dd-join-columns">Columns: {secondTable.columns.join(", ")}</p>
          {secondTable.file && (
            <SplitBy
              label="Split this table by"
              delimiter={secondTable.delimiter}
              onChange={(delimiter) => addSecondTable(secondTable.file, { delimiter })}
              disabled={readingSecond}
            />
          )}
          <FileNotes notes={secondTable.notes} />
          {joinSuggestions.length ? (
            <ul className="dd-joins" aria-label="Suggested joins">
              {joinSuggestions.map((join) => (
                <JoinSuggestion
                  key={`${join.leftColumn}|${join.rightColumn}`}
                  join={join}
                  rowCount={csvData.length}
                  tableName={secondTable.name}
                  onRun={runJoin}
                />
              ))}
            </ul>
          ) : (
            <p className="dd-join-columns">
              No columns share enough values to suggest a join. You can still write one yourself on the Query page.
            </p>
          )}
        </>
      )}
    </section>
  );
}
