import { useDataDoc } from "../../context/DataDocContext.jsx";
import { PenLoader } from "../common/PenLoader.jsx";

const BIG_FILE = 25_000_000;

/** Under the bar on every page while the main file is being read. */
export function ReadingStrip() {
  const { readingFile } = useDataDoc();
  return (
    <div role="status">
      {readingFile && (
        <div className="strip strip--busy">
          <PenLoader />
          <p>
            Reading {readingFile.name}...
            {readingFile.size > BIG_FILE && ` At ${Math.round(readingFile.size / 1e6)} MB this can take a while and use a lot of memory.`}
          </p>
        </div>
      )}
    </div>
  );
}
