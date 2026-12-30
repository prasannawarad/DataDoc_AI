/**
 * CSV parser. Reads character by character, so quoted cells may hold commas, newlines
 * and doubled quotes ("" means one quote).
 */

/** Splits the text into rows of cells, skipping blank lines. */
function readRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let wasQuoted = false; // This cell was in quotes, so its spaces are kept.
  let inQuotes = false;
  let line = 1;
  let quoteLine = 0;

  const endCell = () => {
    row.push(wasQuoted ? cell : cell.trim());
    cell = "";
    wasQuoted = false;
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n" || (ch === "\r" && text[i + 1] !== "\n")) line++;
    if (inQuotes) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[++i];
      else inQuotes = false;
    } else if (ch === '"' && !wasQuoted && cell.trim() === "") {
      cell = "";
      wasQuoted = inQuotes = true;
      quoteLine = line;
    } else if (ch === ",") {
      endCell();
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++, line++;
      endRow();
    } else if (!wasQuoted || ch.trim()) {
      cell += ch; // Spaces between a closing quote and the comma are dropped.
    }
  }
  if (inQuotes) throw new Error(`the quote opened on line ${quoteLine} is never closed.`);
  endRow();
  return rows;
}

/** Blank headers become column_3; a repeated "price" becomes price_2. */
function nameColumns(headers) {
  const used = new Set();
  return headers.map((header, i) => {
    const base = header.trim() || `column_${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name) || (name !== base && headers.includes(name)); n++) name = `${base}_${n}`;
    used.add(name);
    return name;
  });
}

export function parseCSV(text) {
  const [headers, ...body] = readRows(text.replace(/^\uFEFF/, ""));
  if (!body.length) throw new Error("CSV must have at least a header and one data row.");

  // A comma at the end of every line makes a last column with no name and no data.
  while (headers.length > 1 && !headers.at(-1).trim() && body.every((cells) => !cells[headers.length - 1])) headers.pop();

  const columns = nameColumns(headers);
  const rows = body.map((cells) => Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? ""])));
  return { columns, rows };
}
