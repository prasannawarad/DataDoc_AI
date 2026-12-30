import { buildDataset, readCsvText } from "./dataset.js";

/** File -> dataset. Rejects with a message for the user. */
export async function openCsv(file, tableName) {
  if (!/\.(csv|tsv|txt)$/i.test(file.name)) throw new Error(`"${file.name}" isn't a CSV file. Save it as CSV and try again.`);
  const buffer = await file.arrayBuffer();
  try {
    return await build(buffer, file.name, tableName);
  } catch (err) {
    throw new Error(`Couldn't read ${file.name}: ${err.message}`);
  }
}

function build(buffer, fileName, tableName) {
  if (typeof Worker === "undefined") {
    const { text, notes } = readCsvText(buffer); // Tests have no workers.
    return buildDataset(text, fileName, tableName, notes);
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./datasetWorker.js", import.meta.url), { type: "module" });
    const finish = (settle) => {
      worker.terminate();
      settle();
    };
    worker.onmessage = ({ data }) => finish(() => (data.error ? reject(new Error(data.error)) : resolve(data.dataset)));
    worker.onerror = () => finish(() => reject(new Error("it may be too big for this browser's memory.")));
    worker.postMessage({ buffer, fileName, tableName }, [buffer]);
  });
}
