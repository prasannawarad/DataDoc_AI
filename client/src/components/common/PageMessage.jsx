import { Marked } from "./Ink.jsx";

/** A whole page that is only a message: not found, nothing open yet, a crash. text is the handwritten bit on top, in a pen mark. */
export function PageMessage({ text, mark = "circle", title, children, actions, role }) {
  return (
    <div className="message" role={role}>
      <Marked mark={mark} seed={5} draw className="message-mark" aria-hidden="true">
        {text}
      </Marked>
      <h1>{title}</h1>
      <div className="message-text">{children}</div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}
