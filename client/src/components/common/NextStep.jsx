import { Link } from "react-router-dom";

/** The one way on at the end of a page. children say why. */
export function NextStep({ to, label, children }) {
  return (
    <div className="next-step">
      <p>{children}</p>
      <Link className="btn btn--blue" to={to}>
        {label}
      </Link>
    </div>
  );
}
