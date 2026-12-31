import { buildDataset, readCsvText } from "./dataset.js";

/**
 * File -> dataset, with the file itself, so it can be read again with another delimiter (options.delimiter).
 * Rejects with a message for the user.
 */
export async function openCsv(file, tableName, options = {}) {
  if (!/\.(csv|tsv|txt)$/i.test(file.name)) throw new Error(`"${file.name}" isn't a CSV file. Save it as CSV and try again.`);
  try {
    const buffer = await file.arrayBuffer().catch(() => {
      throw new Error("the browser can't open it. If it was moved or changed, choose it again.");
    });
    return { ...(await build(buffer, file.name, tableName, options)), file, choseDelimiter: Boolean(options.delimiter) };
  } catch (err) {
    throw new Error(`Couldn't read ${file.name}: ${err.message}`);
  }
}

function build(buffer, fileName, tableName, options) {
  if (typeof Worker === "undefined") {
    const { text, notes } = readCsvText(buffer); // Tests have no workers.
    return buildDataset(text, fileName, tableName, notes, options);
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./datasetWorker.js", import.meta.url), { type: "module" });
    const finish = (settle) => {
      worker.terminate();
      settle();
    };
    let hasLoaded = false;
    worker.onmessage = ({ data }) => {
      if (data.ready) hasLoaded = true;
      else finish(() => (data.error ? reject(new Error(data.error)) : resolve(data.dataset)));
    };
    worker.onerror = () => {
      const reason = hasLoaded ? "it may be too big for this browser's memory." : "part of the app didn't load. Check your connection and reload the page.";
      finish(() => reject(new Error(reason)));
    };
    worker.postMessage({ buffer, fileName, tableName, options }, [buffer]);
  });
}
