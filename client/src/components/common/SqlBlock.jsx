/** A query with its caption. onEdit adds a link-like button (label: editLabel). as: the heading of the caption. */
export function SqlBlock({ sql, title = "The SQL behind this", onEdit, editLabel = "Edit in Ask", as: Title = "h2" }) {
  return (
    <div className="sql">
      <div className="sql-head">
        <Title>{title}</Title>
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
