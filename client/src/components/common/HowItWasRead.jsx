import { useDataDoc } from "../../context/DataDocContext.jsx";
import { FileNotes } from "./FileNotes.jsx";
import { SplitBy } from "./SplitBy.jsx";

/**
 * The notes on how the main file was read, with "Split by" to correct it. Draws nothing when there is nothing to say,
 * unless `always` is set. A single column usually means the wrong delimiter, so that counts as something to say.
 */
export function HowItWasRead({ always = false }) {
  const { notes, columns, file, delimiter, choseDelimiter, splitFileBy, readingFile } = useDataDoc();
  const hasSomethingToSay = notes.length > 0 || choseDelimiter || columns.length === 1;
  if (!hasSomethingToSay && !(always && file)) return null;
  return (
    <div className="how-read">
      <FileNotes notes={notes} />
      {/* The sample has no file to read again. */}
      {file && <SplitBy delimiter={delimiter} onChange={splitFileBy} disabled={Boolean(readingFile)} />}
    </div>
  );
}
