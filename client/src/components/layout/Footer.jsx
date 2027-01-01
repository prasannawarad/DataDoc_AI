import { useLocation } from "react-router-dom";
import { ROUTES } from "../../constants.js";

const REPO = "https://github.com/prasannawarad/DataDoc_AI";

/** On the first page the section above it says what is sent, in full. */
export function Footer() {
  const isHome = useLocation().pathname === ROUTES.UPLOAD;
  return (
    <footer className="foot">
      <p>
        Built by Prasanna Warad. <a href={REPO}>See the code on GitHub</a>
      </p>
      <p>
        {isHome
          ? "The sample file is made up, with the mistakes put in on purpose."
          : "Files are read in your browser. The optional AI features send Google Gemini column names, a few example values and, for the summary, the first 5 rows."}
      </p>
    </footer>
  );
}
