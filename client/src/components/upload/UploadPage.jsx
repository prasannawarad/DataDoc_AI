import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";

const FEATURES = [
  { icon: "◈", title: "Quality checks", desc: "Finds blanks, duplicates, outliers and mixed spellings" },
  { icon: "⌘", title: "SQL in the browser", desc: "Write it yourself, or ask in English and let AI write it" },
  { icon: "◫", title: "Column profiles", desc: "Says what each column looks like, and why" },
  { icon: "⧉", title: "Join two files", desc: "Suggests matching columns and warns about repeated rows" },
];

export function UploadPage() {
  const { fileInputRef, handleFileUpload, handleDrop, loadSample } = useDataDoc();
  const navigate = useNavigate();
  const [dragging, setDragging] = useState(false);

  return (
    // The whole page takes drops, so a near miss doesn't make the browser open the file.
    <div
      className="dd-page-upload"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={(e) => {
        setDragging(false);
        handleDrop(e);
      }}
    >
      <div className="dd-hero-wrap">
        <h1 className="dd-hero-title">
          Debug your <span style={{ color: "var(--accent)" }}>data</span>
        </h1>
        <p className="dd-hero-sub">
          Open a CSV to see what is wrong with it, look at the rows behind each problem, and query it
          with SQL or plain English.
        </p>
      </div>

      <button
        type="button"
        className={`drop-zone dd-drop-zone ${dragging ? "dd-drop-zone--active" : ""}`}
        onClick={() => fileInputRef.current?.click()}
      >
        <span className="dd-drop-icon" aria-hidden="true">◆</span>
        <span className="dd-drop-title">{dragging ? "Drop it here" : "Drop a CSV here"}</span>
        <span className="dd-drop-hint">or click to choose a file</span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        aria-label="CSV file"
        onChange={handleFileUpload}
        hidden
      />

      <div className="dd-sample">
        <div>
          <h2 className="dd-sample-title">No file handy?</h2>
          <p className="dd-sample-desc">
            204 made-up shop orders with mistakes left in, a customers table to join, and a 5-step tour. No AI
            needed.
          </p>
        </div>
        <button
          type="button"
          className="dd-btn-primary"
          onClick={() => {
            loadSample();
            navigate(ROUTES.QUERY);
          }}
        >
          Try it with sample data
        </button>
      </div>

      <div className="dd-feature-grid">
        {FEATURES.map((f) => (
          <div key={f.title} className="dd-feature-card">
            <div className="dd-feature-icon" aria-hidden="true">{f.icon}</div>
            <h2 className="dd-feature-title">{f.title}</h2>
            <p className="dd-feature-desc">{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
