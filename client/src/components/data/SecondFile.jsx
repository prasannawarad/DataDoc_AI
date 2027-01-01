import { useRef } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { count } from "../../lib/issueText.js";
import { FileNotes } from "../common/FileNotes.jsx";
import { PenLoader } from "../common/PenLoader.jsx";
import { SplitBy } from "../common/SplitBy.jsx";

const MAX_COLUMNS = 12;

function Join({ join, rowCount, tableName, onRun }) {
  const lost = rowCount - join.matchedRows;
  const n = (v) => v.toLocaleString("en-US");
  const columns = join.leftColumn === join.rightColumn ? join.leftColumn : `${join.leftColumn} and ${join.rightColumn}`;
  return (
    <li>
      <div>
        <h3>
          {join.matchedRows === rowCount ? `All ${count(rowCount, "row")}` : `${n(join.matchedRows)} of your ${count(rowCount, "row")}`} find a match on {columns}
        </h3>
        <div className="data-match" aria-hidden="true">
          <span style={{ width: `${(join.matchedRows / rowCount) * 100}%` }} />
        </div>
        <p>
          {lost > 0 && `${count(lost, "row")} without a match would be left out. `}
          {join.rightUnique && `Each match is one row of ${tableName}, so nothing is counted twice. `}
          The result has {count(join.joinedRows, "row")}.
        </p>
        {join.warning && <p className="data-join-warning">{join.warning}</p>}
        <p className="data-technical">
          In technical terms: a {join.cardinality} inner join, <code>data.{join.leftColumn} = {tableName}.{join.rightColumn}</code>
        </p>
      </div>
      <button type="button" className="btn btn--small" onClick={() => onRun(join)}>
        Join them
      </button>
    </li>
  );
}

/** Add a second CSV and pick from the suggested ways to join it. */
export function SecondFile({ onRunQuery }) {
  const { csvData, fileName, secondTable, readingSecond, addSecondTable, clearSecondTable, joinSuggestions } = useDataDoc();
  const inputRef = useRef(null);
  const choose = () => inputRef.current?.click();

  const runJoin = (join) =>
    onRunQuery(join.sql, {
      question: `Join ${secondTable.name} on ${join.leftColumn}`,
      explanation: `Rows without a match are left out. ${join.warning ?? ""}`.trim(),
    });

  return (
    <section className="data-section data-more" aria-labelledby="second-title">
      <h2 id="second-title">{secondTable ? "Your second file" : "Add a second file"}</h2>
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
      {readingSecond ? (
        <p className="data-reading" role="status">
          <PenLoader /> Reading the file…
        </p>
      ) : !secondTable ? (
        <div className="data-add">
          <p>
            Orders in one file and customers in another? Add the other one and DataDoc finds the column that links them. It is read in
            this browser, like the first.
          </p>
          <button type="button" className="btn btn--line" onClick={choose}>
            Choose a second CSV
          </button>
        </div>
      ) : (
        <>
          <div className="data-pair">
            <p><strong>{fileName}</strong> {count(csvData.length, "row")}, called <code>data</code> in SQL</p>
            <p><strong>{secondTable.fileName}</strong> {count(secondTable.rows.length, "row")}, called <code>{secondTable.name}</code> in SQL</p>
          </div>
          <div className="data-second">
            <p>
              Its columns: {secondTable.columns.slice(0, MAX_COLUMNS).join(", ")}
              {secondTable.columns.length > MAX_COLUMNS && ` and ${secondTable.columns.length - MAX_COLUMNS} more`}.
            </p>
            <div className="actions">
              <button type="button" className="btn btn--line btn--small" onClick={choose}>
                Replace
              </button>
              <button type="button" className="btn btn--line btn--small" onClick={clearSecondTable}>
                Remove
              </button>
            </div>
          </div>
          <FileNotes notes={secondTable.notes} />
          {secondTable.file && (
            <SplitBy
              label="Split this file by"
              delimiter={secondTable.delimiter}
              onChange={(delimiter) => addSecondTable(secondTable.file, { delimiter })}
              disabled={readingSecond}
            />
          )}
          {joinSuggestions.length ? (
            <ul className="data-joins" aria-label="Suggested joins">
              {joinSuggestions.map((join) => (
                <Join key={`${join.leftColumn}|${join.rightColumn}`} join={join} rowCount={csvData.length} tableName={secondTable.name} onRun={runJoin} />
              ))}
            </ul>
          ) : (
            <p className="data-no-join">No two columns share enough values to link these files. You can still write a join yourself in Ask.</p>
          )}
        </>
      )}
    </section>
  );
}
