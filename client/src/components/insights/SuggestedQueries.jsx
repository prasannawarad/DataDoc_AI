import { useNavigate } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";

export function SuggestedQueries({ queries }) {
  const navigate = useNavigate();
  const { setNlQuery } = useDataDoc();

  if (!queries?.length) return null;

  return (
    <div className="dd-card">
      <h2 className="dd-card-title">Suggested Questions</h2>
      <div className="dd-suggested-wrap">
        {queries.map((q, i) => (
          <button
            key={i}
            type="button"
            className="dd-suggest-chip hover-lift"
            onClick={() => {
              setNlQuery(q);
              navigate(ROUTES.QUERY);
            }}
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
