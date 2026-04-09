import { useDataDoc } from "../../context/DataDocContext.jsx";

export function UploadPage() {
  const { fileInputRef, handleFileUpload, handleDrop } = useDataDoc();

  return (
    <div className="dd-page-upload">
      <div className="dd-hero-wrap">
        <h1 className="dd-hero-title">
          Talk to your <span style={{ color: "var(--accent)" }}>data</span>
        </h1>
        <p className="dd-hero-sub">
          Upload a CSV and ask questions in plain English. DataDoc AI generates SQL, executes queries,
          and visualizes results — all in your browser.
        </p>
      </div>

      <div
        className="drop-zone dd-drop-zone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          onChange={handleFileUpload}
          style={{ display: "none" }}
        />
        <div className="dd-drop-icon">◆</div>
        <h3 className="dd-drop-title">Drop your CSV here</h3>
        <p className="dd-drop-hint">or click to browse · CSV files up to 50MB</p>
      </div>

      <div className="dd-feature-grid">
        {[
          { icon: "⌘", title: "Natural Language SQL", desc: "Ask questions in English, get SQL + results" },
          { icon: "◈", title: "Auto Insights", desc: "AI-powered anomaly detection & trends" },
          { icon: "◫", title: "Smart Charts", desc: "Auto-generated Plotly visualizations" },
          { icon: "⏱", title: "Query History", desc: "Review past queries and results" },
        ].map((f, i) => (
          <div key={i} className="dd-feature-card">
            <div className="dd-feature-icon">{f.icon}</div>
            <h4 className="dd-feature-title">{f.title}</h4>
            <p className="dd-feature-desc">{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
