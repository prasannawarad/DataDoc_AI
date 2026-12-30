import { useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { buildDataset } from "../lib/dataset.js";
import { csvFileError } from "../lib/csvFile.js";
import { ROUTES } from "../constants.js";

/** Upload or drop of the main CSV. onDataset receives everything buildDataset() works out. */
export function useCsvParser({ onDataset, onError }) {
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  const readFile = useCallback(
    async (file) => {
      const wrongType = csvFileError(file);
      if (wrongType) return onError(wrongType);
      try {
        onDataset(buildDataset(await file.text(), file.name));
        navigate(ROUTES.EXPLORE);
      } catch (err) {
        onError("Failed to parse CSV: " + err.message);
      }
    },
    [navigate, onDataset, onError]
  );

  const handleFileUpload = useCallback(
    (e) => {
      const file = e.target.files?.[0];
      if (file) readFile(file);
      e.target.value = ""; // So choosing the same file again still counts as a change.
    },
    [readFile]
  );

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0];
      if (file) readFile(file);
    },
    [readFile]
  );

  return { fileInputRef, handleFileUpload, handleDrop };
}
