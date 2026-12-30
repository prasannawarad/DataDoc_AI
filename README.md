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

- **Quality checks**: missing values, duplicate rows, outliers, text in number columns, mixed spellings, and columns with too many values to group by
- **Problem and fix queries**: each issue has one query for the rows and one for a cleaned result. They only read. The app never changes your file or the loaded data
- **SQL engine** written for this project: `GROUP BY`, `HAVING`, `IN`, `BETWEEN`, `IS NULL`, one `INNER JOIN` and more ([full list](PROJECT_STATE.md#sql-engine))
- **Column profiles** with a role and a reason
- **Second CSV** with suggested join columns and a warning when a join would repeat rows
- **Follow-up chips**, charts, query history and a Markdown report export
- **Sample data** with a 5-step guided tour

With a Gemini key:

- **Plain English to SQL**
- **Written summary** with findings and advice for the top issues

If the AI is missing, over its limit or slow, the app says so and the rest keeps working.

## Architecture

Data stays client-side (CSV parsing + SQL execution). Gemini calls are proxied through an Express server to keep the API key off the frontend.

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

This runs the client's Vitest tests. GitHub Actions runs them and the build on every push and pull request.

## Deploy

`netlify.toml` builds the page and its API function together, on one domain. In Netlify, link this repo and set `GEMINI_API_KEY` as an environment variable. Uploading `client/dist` by hand publishes the page without its API, so the AI features don't work. The rest does.

## Known limitations

The free Gemini API tier limits requests per minute and per day. Insights generation makes up to **four sequential calls** (one base report plus up to three per-issue requests). If the app says the free limit is used up, wait about **60 seconds** and use **Try AI again** on the Insights page.

## Tech stack

- **Frontend**: React 18 + Vite, React Router, Plotly (basic build, loaded when the first chart is drawn)
- **Backend**: one Gemini proxy with rate limiting, run by Express locally and as a Netlify Function when deployed
- **AI**: Google Gemini 3.5 Flash-Lite, with Gemini 3.6 Flash as the backup

## License

MIT — see [LICENSE](LICENSE).

**Built by [Prasanna Warad](https://linkedin.com/in/prasannawarad)** · MS ITM @ UT Dallas
