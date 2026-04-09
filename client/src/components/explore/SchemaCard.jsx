import { useDataDoc } from "../../context/DataDocContext.jsx";

export function SchemaCard() {
  const { columns, columnTypes } = useDataDoc();

  return (
    <div className="dd-card">
      <h3 className="dd-card-title">Schema</h3>
      <div className="dd-schema-wrap">
        {columns.map((col) => (
          <div key={col} className="dd-schema-chip">
            <span
              className={`dd-schema-chip-type ${
                columnTypes[col] === "number"
                  ? "dd-schema-chip-type--num"
                  : columnTypes[col] === "date"
                    ? "dd-schema-chip-type--date"
                    : "dd-schema-chip-type--txt"
              }`}
            >
              {columnTypes[col] === "number" ? "NUM" : columnTypes[col] === "date" ? "DATE" : "TXT"}
            </span>
            <span className="dd-schema-chip-name">{col}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
