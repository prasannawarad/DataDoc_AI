import { Link } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { count } from "../../lib/issueText.js";
import { linesName } from "../../lib/issueView.js";
import { Grade } from "../common/Grade.jsx";
import { MarkedTable } from "../common/MarkedTable.jsx";

const CHECKS = [
  "Blank cells",
  "Rows that repeat another row",
  "Numbers far from the rest",
  "Words in number columns",
  "One name spelled in different ways",
  "Dates written in two orders",
  "Numbers that start with a zero",
  "Text columns with a new value in nearly every row",
  "Rows longer or shorter than the header",
];

const FIRST_ROWS = 5;

/** The Problems page of a file that has none. The first rows are there to check that it was read the right way. */
export function NothingToMark({ table: { rows, columns, rowLines } }) {
  return (
    <section className="pb-perfect">
      <Grade score={100} size="l" draw />
      <h1>Nothing to mark</h1>
      <p className="pb-reason">
        All {count(rows.length, "row")} and {count(columns.length, "column")} came through every check. That doesn&apos;t prove the values
        are right, but nothing looks out of place.
      </p>
      <div className="actions">
        <Link className="btn btn--blue" to={ROUTES.QUERY}>
          Now ask a question
        </Link>
        <Link className="btn btn--line" to={ROUTES.DATA}>
          Look at the data
        </Link>
      </div>
      <MarkedTable
        columns={columns}
        rows={rows.slice(0, FIRST_ROWS)}
        numbers={rowLines}
        numbersLabel={linesName(rowLines)}
        total={rows.length}
        label="The first rows of your file"
      />
      <h2>What was checked</h2>
      <ul className="pb-checks">
        {CHECKS.map((check) => (
          <li key={check}>{check}</li>
        ))}
      </ul>
    </section>
  );
}
