/** Says how a file was read, when that involved a choice: delimiter, date order, encoding. */
export function FileNotes({ notes }) {
  if (!notes.length) return null;
  return (
    <ul className="dd-file-notes" aria-label="How this file was read">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}
