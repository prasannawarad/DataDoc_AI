/** Under the bar on every page. For AI failures use AiNotice, since everything else still works then. */
export function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div className="strip strip--error" role="alert">
      <p>{message}</p>
      <button type="button" className="link" aria-label="Dismiss error" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
