import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { PageMessage } from "../common/PageMessage.jsx";

/** The pages about a file, or a way to open one. A reload ends here too, since nothing is saved. */
export function RequireData({ children }) {
  const { csvData, datasetId, loadSample, fileInputRef } = useDataDoc();
  const navigate = useNavigate();

  // Another file (or another delimiter) means other columns, so the page drops its choices.
  if (csvData) return <div key={datasetId} className="page">{children}</div>;
  return (
    <PageMessage
      text="?"
      mark="box"
      title="No file is open yet"
      actions={
        <>
          <button
            type="button"
            className="btn"
            onClick={() => {
              loadSample();
              navigate(ROUTES.EXPLORE);
            }}
          >
            Try the sample file
          </button>
          <button type="button" className="btn btn--line" onClick={() => fileInputRef.current?.click()}>
            Open my CSV
          </button>
        </>
      }
    >
      <p>Files stay in this browser and nothing is saved, so a page reload closes them.</p>
    </PageMessage>
  );
}
