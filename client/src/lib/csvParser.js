/**
 * CSV parser. Finds the delimiter, and never drops a cell: rows longer than the header get
 * extra_1, extra_2, ... columns. Reads character by character, so quoted cells may hold commas, newlines
 * and doubled quotes ("" means one quote).
 */

const DELIMITERS = ["\t", ";", "|", ","]; // The comma is last: it also turns up inside text and numbers, so it loses a tie.
const SAMPLE_ROWS = 20;
const MAX_EXTRA_COLUMNS = 10;

/** Splits the text into { cells, line }, skipping blank lines. Stops after maxRows. */
function readRows(text, delimiter, maxRows = Infinity) {
  const rows = [];
  let row = [];
  let cell = "";
  let wasQuoted = false; // This cell was in quotes, so its spaces are kept.
  let inQuotes = false;
  let line = 1;
  let quoteLine = 0;
  let rowLine = 1;

  const endCell = () => {
    row.push(wasQuoted ? cell : cell.trim());
    cell = "";
    wasQuoted = false;
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c.trim() !== "")) rows.push({ cells: row, line: rowLine });
    row = [];
  };

  for (let i = 0; i < text.length && rows.length < maxRows; i++) {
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
    } else if (ch === delimiter) {
      endCell();
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++, line++;
      endRow();
      rowLine = line;
    } else if (!wasQuoted || ch.trim()) {
      cell += ch; // Spaces between a closing quote and the comma are dropped.
    }
  }
  if (rows.length >= maxRows) return rows;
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

/** The delimiter that splits the most sampled rows into as many cells as the header has, and any others that do so just as well. */
function findDelimiter(text) {
  let best = { delimiter: ",", share: 0 };
  let alsoFits = [];
  for (const delimiter of DELIMITERS) {
    let rows;
    try {
      rows = readRows(text, delimiter, SAMPLE_ROWS);
    } catch {
      continue; // An unclosed quote. The real read reports it.
    }
    const width = rows[0]?.cells.length ?? 0;
    const share = width > 1 ? rows.filter((r) => r.cells.length === width).length / rows.length : 0;
    if (share > best.share) {
      best = { delimiter, share };
      alsoFits = [];
    } else if (share && share === best.share) alsoFits.push(delimiter);
  }
  return { delimiter: best.delimiter, alsoFits };
}

/**
 * Returns { columns, rows, rowLines, delimiter, alsoFits, extraColumns, longLines, shortLines, shortWidths }.
 * longLines and shortLines hold file line numbers, shortWidths how many cells each short row has, and rowLines the line
 * each row starts on. Pass a delimiter to overrule the file's own and the search.
 */
export function parseCSV(rawText, chosenDelimiter) {
  const text = rawText.replace(/^\uFEFF/, "");
  const named = /^sep=(.)\r?\n/i.exec(text); // Excel writes this line to name the delimiter.
  const body = named ? text.slice(named[0].length) : text;
  const given = chosenDelimiter ?? named?.[1];
  const { delimiter, alsoFits } = given ? { delimiter: given, alsoFits: [] } : findDelimiter(body);

  const [first, ...lines] = readRows(body, delimiter);
  if (!lines.length) throw new Error("This file needs a row of column names and at least one row of data.");
  const headers = first.cells;
  // A delimiter at the end of every line makes a last column with no name and no data.
  while (headers.length > 1 && !headers.at(-1).trim() && lines.every(({ cells }) => !cells[headers.length - 1])) headers.pop();

  const width = headers.length;
  const offset = named ? 1 : 0;
  const longLines = [];
  const shortLines = [];
  const shortWidths = [];
  let extraCount = 0;
  for (const { cells, line } of lines) {
    while (cells.length > width && !cells.at(-1).trim()) cells.pop();
    if (cells.length > width) {
      longLines.push(line + offset);
      // A very long row keeps its tail together in the last extra column.
      if (cells.length > width + MAX_EXTRA_COLUMNS) cells.push(cells.splice(width + MAX_EXTRA_COLUMNS - 1).join(delimiter));
      extraCount = Math.max(extraCount, cells.length - width);
    } else if (cells.length < width) {
      shortLines.push(line + offset);
      shortWidths.push(cells.length);
    }
  }
  const columns = nameColumns([...headers, ...Array.from({ length: extraCount }, (_, i) => `extra_${i + 1}`)]);
  const rows = lines.map(({ cells }) => Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? ""])));
  const rowLines = lines.map(({ line }) => line + offset);
  return { columns, rows, rowLines, delimiter, alsoFits, extraColumns: columns.slice(width), longLines, shortLines, shortWidths };
}
