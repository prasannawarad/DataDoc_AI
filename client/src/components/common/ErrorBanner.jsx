export function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div className="dd-error-banner">
      <span>⚠️</span>
      <span className="dd-error-banner-msg">{message}</span>
      <button type="button" className="dd-error-dismiss" onClick={onDismiss}>
        ✕
      </button>
    </div>
  );
}
