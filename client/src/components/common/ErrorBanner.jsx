export function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div className="dd-error-banner" role="alert">
      <span aria-hidden="true">⚠️</span>
      <span className="dd-error-banner-msg">{message}</span>
      <button type="button" className="dd-error-dismiss" aria-label="Dismiss error" onClick={onDismiss}>
        ✕
      </button>
    </div>
  );
}
