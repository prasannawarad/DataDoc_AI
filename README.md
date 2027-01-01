# AI Data Debugger (DataDoc AI)

DataDoc AI opens a CSV in the browser, finds data quality problems, and shows you the rows behind each one. You can query the data with SQL, or ask in plain English and let Gemini write the SQL. Everything except the English questions and the written summary works without AI.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_3.5_Flash--Lite-API-4285F4?logo=google&logoColor=white)
![Plotly](https://img.shields.io/badge/Plotly.js-Charting-3F4F75?logo=plotly&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

## Screenshots

All taken from the app with its built-in sample file, and no AI key.

**The first page** marks up real rows of the sample. Every mark says why it is there, and can show the sheet without it.

![First page with a marked-up spreadsheet and the grade 59/100](docs/screenshots/home.png)

**Problems.** The grade, the list of problems, and the rows behind each one. A switch shows the data without them.

![Problems page with four repeated rows struck through in red](docs/screenshots/problems.png)

**Ask.** SQL or plain English, with ready-made questions, a chart, follow-ups and the SQL that ran.

![Ask page with a bar chart and a table of the average order in each region](docs/screenshots/ask.png)

**Data.** What each column holds, averages, and a second file to join.

![Data page with one cell per column: its most common values or a small histogram, and its problems](docs/screenshots/data.png)

**Summary.** Everything that was marked, an optional AI summary, and a report to download.

![Summary page with the grade 59/100 and seven problems](docs/screenshots/summary.png)

To try it, run the app and press **Try the sample file**.

## Features

Without AI:

- **Quality checks**: missing values, duplicate rows, outliers, text in number columns, mixed spellings, rows with more or fewer cells than the header (with line numbers), day-first and month-first dates in one column, and stray leading zeros. A column where nearly every value differs is noted, but costs no points
- **Careful reading**: finds the delimiter (comma, semicolon, tab, pipe), day-first dates, decimal commas, thousands separators and older text encodings, and says when it did. A value is converted only when its column, or the rest of the file, shows what it means. Otherwise the text stays as it is and the page says so. No cell is dropped, and **Split by** on the Data page reads the file again with another delimiter
- **Rows and cleaned results**: each problem shows its rows, and where a safe query exists, a cleaned result. They only read. The app never changes your file or the loaded data
- **SQL engine** written for this project: `GROUP BY`, `HAVING`, `IN`, `BETWEEN`, `IS NULL`, one `INNER JOIN` and more ([full list](PROJECT_STATE.md#sql-engine))
- **Column profiles** with a role and a reason
- **Second CSV** with suggested join columns and a warning when a join would repeat rows
- **Help with SQL**: an error says how to fix it, and a query that finds nothing offers the values that are there
- **Follow-up questions**, charts, query history and a Markdown report
- **Ready-made questions** that need no AI: five for the sample, and others made from the columns of your own file

With a Gemini key:

- **Plain English to SQL**
- **Written summary** with findings and advice for the top three issues

If the AI is missing, over its limit or slow, the app says so and the rest keeps working.

## What leaves the browser

Files are parsed and queried in the browser. Nothing is sent until you use an AI feature. The Ask and Summary pages say what goes out, and "See exactly what is sent" shows the request itself:

- **A plain English question** sends the question, the row and column counts, and each column's name, type, number of distinct values and up to 3 example values (40 characters each). Only the first 60 columns of a table are sent. With two tables open, it sends this for both, with the second one's name, which comes from its file name.
- **Write AI summary** sends the same column details for the main table, its first 5 rows (cells cut to 80 characters), the quality score and up to 20 issue descriptions, which can quote cells (cut to 80 characters). The second table isn't sent.

The server passes this to the Google Gemini API. A very small file can fit in that sample completely, so don't use the AI features on data you can't share. The code is `client/src/lib/aiPayload.js`.

## Architecture

CSV parsing, checks and SQL run in the browser, with files read in a Web Worker. AI requests go through a small server that keeps the API key off the page. The browser sends data, not a prompt: the server checks it and writes the prompt itself (`server/src/prompts.js`), which limits misuse of the API as a general Gemini proxy. It also refuses requests from other sites and limits how often it can be called. This protects the quota. It is not a login: a script can fake its origin, and a question can still carry other text.

**Flow:**

CSV → Client Parser → SQL Engine (in-browser) → Gemini proxy → Gemini API → UI

The proxy is `server/src/askGemini.js`. The Express server uses it locally, and `netlify/functions/gemini.mjs` uses it when the site is deployed on Netlify.

## Setup

### Prerequisites

- Node.js 18+
- Optional: a [Gemini API key](https://aistudio.google.com/apikey) for the AI features (server-side only)

### 1) Install

The repo root **`package.json` does not use npm workspaces**—each app has its own dependencies. Install the root helper, then install client and server:

```bash
# Root: installs `concurrently` (used by `npm run dev` at the repo root)
npm install

# Client + server dependencies
cd client && npm install && cd ../server && npm install
```

### 2) Add env (only for the AI features)

Create `server/.env`:

```env
GEMINI_API_KEY=your_key_here
PORT=3001
```

Create `client/.env`:

```env
VITE_API_BASE_URL=http://localhost:3001
```

### 3) Run client + server

From the repo root:

```bash
npm run dev
```

This starts **both** processes: the **Vite** dev server (default **http://localhost:5173**) and the **Express** Gemini proxy (default **http://localhost:3001**).

### Test

```bash
npm test
```

This runs the client's Vitest tests, then the server's tests (Express and the Netlify function, with a fake Gemini). GitHub Actions runs them and the build on every push and pull request.

## Deploy

`netlify.toml` builds the page and its API function together, on one domain. In Netlify, link this repo and set `GEMINI_API_KEY` as an environment variable. Uploading `client/dist` by hand publishes the page without its API, so the AI features don't work. The rest does.

## Known limitations

- The free Gemini tier limits requests per minute and per day. A question or a summary is one request from the app, but when Gemini is busy the server retries, up to five calls in all. If the app says the limit is used up, wait a minute, or until the next day.
- Everything is held in memory. In Chromium on an Apple Silicon Mac, a 53 MB file with 550,000 rows opened in about 6 seconds. The app warns above 25 MB. A page reload loses the file and the history.
- Dates such as 03/04/2024 are read as month first if no row in the column shows otherwise. With dots or dashes (03.04.2024) they stay text. The app says so in both cases.
- `1,125` alone in a semicolon file could be 1.125 or 1125. If no other column shows the decimal style, it stays text and can't be added up.

## Tech stack

- **Frontend**: React 18 + Vite, React Router, Plotly (basic build, loaded when the first chart is drawn)
- **Backend**: one Gemini proxy with rate limiting, run by Express locally and as a Netlify Function when deployed
- **AI**: Google Gemini 3.5 Flash-Lite, with Gemini 3.6 Flash as the backup

## License

MIT — see [LICENSE](LICENSE).

**Built by [Prasanna Warad](https://linkedin.com/in/prasannawarad)** · MS ITM @ UT Dallas
