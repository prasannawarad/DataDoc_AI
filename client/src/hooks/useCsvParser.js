import { useRef, useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { openCsv } from "../lib/openCsv.js";
import { ROUTES } from "../constants.js";

/** Upload or drop of the main CSV. onDataset receives everything buildDataset() works out. */
export function useCsvParser({ onDataset, onError }) {
  const fileInputRef = useRef(null);
  const navigate = useNavigate();
  const [readingFile, setReadingFile] = useState(null); // { name, size } while a file is being read.
  const latestRead = useRef(0); // Only the newest file counts, however long an older one takes.

  const cancelRead = useCallback(() => {
    latestRead.current++;
    setReadingFile(null);
  }, []);

  const readFile = useCallback(
    async (file, { others = [], ...options } = {}) => {
      const read = ++latestRead.current;
      setReadingFile({ name: file.name, size: file.size });
      onError("");
      try {
        const dataset = await openCsv(file, "data", options);
        if (read !== latestRead.current) return;
        const left = others.map((f) => f.name).join(", ");
        // One file opens in place of the last. The Data page has the place for another one.
        const notes = left ? [`Only ${file.name} was opened, not ${left}. You can add a second file on the Data page.`, ...dataset.notes] : dataset.notes;
        onDataset({ ...dataset, notes });
        if (!options.delimiter) navigate(ROUTES.EXPLORE); // Reading the same file again stays on the page.
      } catch (err) {
        if (read === latestRead.current) onError(err.message);
      } finally {
        if (read === latestRead.current) setReadingFile(null);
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
      const [file, ...others] = e.dataTransfer.files ?? [];
      if (file) readFile(file, { others });
    },
    [readFile]
  );

  return { readFile, fileInputRef, handleFileUpload, handleDrop, readingFile, cancelRead };
}
