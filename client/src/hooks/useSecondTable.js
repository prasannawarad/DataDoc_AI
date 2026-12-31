import { useCallback, useMemo, useRef, useState } from "react";
import { tableNameFromFile } from "../lib/dataset.js";
import { openCsv } from "../lib/openCsv.js";
import { suggestJoinKeys } from "../lib/joinKeys.js";

/** The optional second CSV, and which columns could join it to the main one. */
export function useSecondTable({ csvData, columns, setError }) {
  const [secondTable, setSecondTable] = useState(null);
  const [readingSecond, setReadingSecond] = useState(false);
  const latestRead = useRef(0); // A file still being read is ignored once something newer happens.

  const replaceSecondTable = useCallback((dataset) => {
    latestRead.current++;
    setReadingSecond(false);
    setSecondTable(dataset);
  }, []);
  const clearSecondTable = useCallback(() => replaceSecondTable(null), [replaceSecondTable]);

  /** Takes a File, and perhaps { delimiter }. Resolves to the new table, or null after setting the error. */
  const addSecondTable = useCallback(
    async (file, options) => {
      if (!file) return null;
      const read = ++latestRead.current;
      setError("");
      setReadingSecond(true);
      try {
        const dataset = await openCsv(file, tableNameFromFile(file.name), options);
        if (read !== latestRead.current) return null;
        setSecondTable(dataset);
        return dataset;
      } catch (err) {
        if (read === latestRead.current) setError(err.message);
        return null;
      } finally {
        if (read === latestRead.current) setReadingSecond(false);
      }
    },
    [setError]
  );

  const joinSuggestions = useMemo(
    () => (csvData && secondTable ? suggestJoinKeys({ name: "data", rows: csvData, columns }, secondTable) : []),
    [csvData, columns, secondTable]
  );

  return { secondTable, readingSecond, addSecondTable, clearSecondTable, replaceSecondTable, joinSuggestions };
}
