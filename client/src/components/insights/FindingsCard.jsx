/** `findings` is a list of plain sentences, as the prompts in lib/gemini.js ask for. */
export function FindingsCard({ findings }) {
  if (!findings?.length) return null;

  return (
    <div className="dd-card">
      <h2 className="dd-card-title">Key Findings</h2>
      {findings.map((finding, i) => (
        <div key={i} className="dd-finding" style={{ borderLeft: "3px solid var(--accent)" }}>
          <p className="dd-finding-body">{finding}</p>
        </div>
      ))}
    </div>
  );
}
