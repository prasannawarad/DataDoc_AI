import { useCallback, useMemo, useRef, useState } from "react";
import { buildDataset, tableNameFromFile } from "../lib/dataset.js";
import { csvFileError } from "../lib/csvFile.js";
import { suggestJoinKeys } from "../lib/joinKeys.js";

/** The optional second CSV, and which columns could join it to the main one. */
export function useSecondTable({ csvData, columns, setError }) {
  const [secondTable, setSecondTable] = useState(null);
  const latestRead = useRef(0); // A file still being read is ignored once something newer happens.

  const replaceSecondTable = useCallback((dataset) => {
    latestRead.current++;
    setSecondTable(dataset);
  }, []);
  const clearSecondTable = useCallback(() => replaceSecondTable(null), [replaceSecondTable]);

  /** Takes a File. Resolves to the new table, or null after setting the error. */
  const addSecondTable = useCallback(
    async (file) => {
      if (!file) return null;
      const wrongType = csvFileError(file);
      if (wrongType) {
        setError(wrongType);
        return null;
      }
      const read = ++latestRead.current;
      setError("");
      try {
        const text = await file.text();
        if (read !== latestRead.current) return null;
        const dataset = buildDataset(text, file.name, tableNameFromFile(file.name));
        setSecondTable(dataset);
        return dataset;
      } catch (err) {
        if (read === latestRead.current) setError("Failed to parse CSV: " + err.message);
        return null;
      }
    },
    [setError]
  );

  const joinSuggestions = useMemo(
    () => (csvData && secondTable ? suggestJoinKeys({ name: "data", rows: csvData, columns }, secondTable) : []),
    [csvData, columns, secondTable]
  );

  return { secondTable, addSecondTable, clearSecondTable, replaceSecondTable, joinSuggestions };
}
