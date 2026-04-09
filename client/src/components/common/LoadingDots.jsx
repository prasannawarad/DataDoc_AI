export function LoadingDots({ className = "" }) {
  return (
    <div className={`dd-loading-row ${className}`.trim()}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="dd-loading-dot"
          style={{ animation: `pulse 1s ease ${i * 0.15}s infinite` }}
        />
      ))}
    </div>
  );
}
