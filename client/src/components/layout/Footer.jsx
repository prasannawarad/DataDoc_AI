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
          : "Files are read in your browser. AI is optional: a question sends Google Gemini the question, column names and a few example values. A summary sends those columns too, with the first 5 rows and the problems found."}
      </p>
    </footer>
  );
}
