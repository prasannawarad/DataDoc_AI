import { buildDataset, readCsvText } from "./dataset.js";

/** Runs the CSV pipeline off the main thread, so a big file doesn't freeze the page. */
self.postMessage({ ready: true }); // Tells openCsv.js that this script loaded.

self.onmessage = ({ data: { buffer, fileName, tableName, options } }) => {
  try {
    const { text, notes } = readCsvText(buffer);
    self.postMessage({ dataset: buildDataset(text, fileName, tableName, notes, options) });
  } catch (err) {
    self.postMessage({ error: err.message });
  }
};
