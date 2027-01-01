const FIRST = 2;

/** Says how a file was read, when that involved a choice: delimiter, date order, encoding. Long lists start folded. */
export function FileNotes({ notes }) {
  if (!notes.length) return null;
  const items = (list) => list.map((note) => <li key={note}>{note}</li>);
  // Folding away a single note would save nothing.
  const cut = notes.length > FIRST + 1 ? FIRST : notes.length;
  return (
    <div className="file-notes">
      <ul aria-label="How this file was read">{items(notes.slice(0, cut))}</ul>
      {notes.length > cut && (
        <details>
          <summary>{notes.length - cut} more notes on how this file was read</summary>
          <ul>{items(notes.slice(cut))}</ul>
        </details>
      )}
    </div>
  );
}
