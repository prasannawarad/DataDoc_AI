/** A query with its caption. onEdit adds a link-like button (label: editLabel). */
export function SqlBlock({ sql, title = "The SQL behind this", onEdit, editLabel = "Edit in Ask" }) {
  return (
    <div className="sql">
      <div className="sql-head">
        <span>{title}</span>
        {onEdit && (
          <button type="button" className="link" onClick={onEdit}>
            {editLabel}
          </button>
        )}
      </div>
      <pre tabIndex={0} aria-label="SQL">
        <code>{sql}</code>
      </pre>
    </div>
  );
}
