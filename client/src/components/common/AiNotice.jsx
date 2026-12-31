/** Says why the AI failed. `children` point to what still works. */
export function AiNotice({ message, children }) {
  if (!message) return null;
  return (
    <div className="notice notice--error" role="alert">
      <p>
        <strong>{message}</strong>
      </p>
      <div>{children}</div>
    </div>
  );
}
