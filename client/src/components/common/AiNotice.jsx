/** Says why the AI failed. `children` point to what still works. */
export function AiNotice({ message, children }) {
  if (!message) return null;
  return (
    <div className="dd-ai-notice" role="alert">
      <p className="dd-ai-notice-msg">{message}</p>
      <div>{children}</div>
    </div>
  );
}
