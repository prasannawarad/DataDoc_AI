import { buildDataset, readCsvText } from "./dataset.js";

/** Runs the CSV pipeline off the main thread, so a big file doesn't freeze the page. */
self.onmessage = ({ data: { buffer, fileName, tableName } }) => {
  try {
    const { text, notes } = readCsvText(buffer);
    self.postMessage({ dataset: buildDataset(text, fileName, tableName, notes) });
  } catch (err) {
    self.postMessage({ error: err.message });
  }
};
