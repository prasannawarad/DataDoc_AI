import { useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { parseCSV } from "../lib/csvParser.js";
import { inferColumnTypes, generateSchemaDescription } from "../lib/schemaInference.js";
import { runQualityChecks } from "../lib/dataQuality.js";
import { ROUTES } from "../constants.js";

/**
 * File upload + CSV parse + schema inference (original handleFileUpload / handleDrop).
 */
export function useCsvParser({
  setContext,
  onError,
}) {
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  const handleFileUpload = useCallback(
    (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const text = ev.target.result;
          const { columns, rows } = parseCSV(text);
          const columnTypes = inferColumnTypes(rows, columns); // { col: 'number'|'string'|'date' }
          const schemaDesc = generateSchemaDescription(columns, columnTypes, rows);
          const qualityReport = runQualityChecks(rows, columns, columnTypes);
          console.log("QUALITY REPORT GENERATED:", qualityReport);

          setContext((prev) => ({
            ...prev,
            csvData: rows,
            columns,
            columnTypes,
            schemaDesc,
            qualityReport,
            fileName: file.name,
          }));
          navigate(ROUTES.EXPLORE);
        } catch (err) {
          onError?.("Failed to parse CSV: " + err.message);
        }
      };
      reader.readAsText(file);
    },
    [navigate, setContext, onError]
  );

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0];
      if (file && file.name.endsWith(".csv")) {
        const input = fileInputRef.current;
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        handleFileUpload({ target: { files: dt.files } });
      }
    },
    [handleFileUpload]
  );

  return { fileInputRef, handleFileUpload, handleDrop };
}
