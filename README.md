# AI Data Debugger (DataDoc AI)

DataDoc AI opens a CSV in the browser, finds data quality problems, and shows you the rows behind each one. You can query the data with SQL, or ask in plain English and let Gemini write the SQL. Everything except the English questions and the written summary works without AI.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_3.5_Flash--Lite-API-4285F4?logo=google&logoColor=white)
![Plotly](https://img.shields.io/badge/Plotly.js-Charting-3F4F75?logo=plotly&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

## Screenshots

All taken from the app with its built-in sample data, and no AI key.

**Quality report.** "Show rows" and "Show fix" run a query and open its result.

![Quality report listing eight issues, each with Show rows and Show fix buttons](docs/screenshots/data-quality.png)

**Query page.** The guided tour, SQL, chart, results and follow-up chips.

![Query page with four of five tour steps done and a line chart of monthly revenue](docs/screenshots/query-tour.png)

**Column profiles.** What each column looks like, and the reason.

![Cards for ten columns with roles such as Primary key, Date, Category and Money](docs/screenshots/column-profiles.png)

**Join suggestions.** Matching columns, overlap, and the row count after the join.

![Suggested join on customer_id where 98.5% of rows find a match](docs/screenshots/join-suggestion.png)

To try it, run the app and click **Try it with sample data** on the [first page](docs/screenshots/upload.png).

## Features

Without AI:

- **Quality checks**: missing values, duplicate rows, outliers, text in number columns, mixed spellings, columns with too many values to group by, rows with more or fewer cells than the header (with line numbers), day-first and month-first dates in one column, and stray leading zeros
- **Careful reading**: finds the delimiter (comma, semicolon, tab, pipe), day-first dates, decimal commas, thousands separators and older text encodings, and says when it did. A value is converted only when its column, or the rest of the file, shows what it means. Otherwise the text stays as it is and the page says so. No cell is dropped, and **Split by** on Explore reads the file again with another delimiter
- **Problem and fix queries**: each issue has one query for the rows and one for a cleaned result. They only read. The app never changes your file or the loaded data
- **SQL engine** written for this project: `GROUP BY`, `HAVING`, `IN`, `BETWEEN`, `IS NULL`, one `INNER JOIN` and more ([full list](PROJECT_STATE.md#sql-engine))
- **Column profiles** with a role and a reason
- **Second CSV** with suggested join columns and a warning when a join would repeat rows
- **Follow-up chips**, charts, query history and a Markdown report export
- **Sample data** with a 5-step guided tour

With a Gemini key:

- **Plain English to SQL**
- **Written summary** with findings and advice for the top three issues

If the AI is missing, over its limit or slow, the app says so and the rest keeps working.

## What leaves the browser

Files are parsed and queried in the browser. Nothing is sent until you use an AI feature:

- **A plain English question** sends the question, the row count, and each column's name, type, number of distinct values and up to 3 example values (40 characters each). Only the first 60 columns of a table are sent. With two tables open, it sends this for both.
- **Write AI summary** sends the same column details for the main table, its first 5 rows (cells cut to 80 characters), the quality score and up to 20 issue descriptions, which can quote values. The second table isn't sent.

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
