# DataDoc AI — Current Project State (Layout, Architecture, Tech Stack)

This document describes the **current** state of the DataDoc AI codebase.

---

## Project layout (repo)

```
DataDoc_AI/
├── client/                        # Vite + React SPA
│   ├── dist/                      # Production build output (generated)
│   ├── index.html                 # Vite entry HTML
│   ├── package.json
│   ├── vite.config.js             # Dev proxy: /api → http://localhost:3001
│   └── src/
│       ├── App.jsx                # Router: /, /explore, /data, /query, /insights. Page titles, error strip
│       ├── main.jsx               # React entry, imports base.css
│       ├── constants.js           # Routes constants
│       ├── context/
│       │   └── DataDocContext.jsx # Single source of truth for data pipeline + query state
│       ├── hooks/
│       │   ├── useCsvParser.js    # Upload/drop → buildDataset()
│       │   ├── useSecondTable.js  # Optional second CSV + join suggestions
│       │   ├── useGemini.js       # ONLY Gemini entrypoint (proxy-only)
│       │   ├── useMedia.js        # Whether a media query matches
│       │   └── useQueryEngine.js  # runSql (no AI), NL → SQL, history
│       ├── lib/
│       │   ├── values.js          # Missing / number / date rules shared by everything below
│       │   ├── csvParser.js       # CSV parsing (quotes, newlines in cells, CRLF, BOM, header names)
│       │   ├── schemaInference.js # inferColumnTypes()
│       │   ├── numberStyle.js     # What commas and points mean in a number column: 1,125 as 1125 or 1.125
│       │   ├── dataset.js         # readCsvText() decoding, buildDataset(): the whole CSV → profile pipeline
│       │   ├── sqlParser.js       # SQL text ⇄ syntax tree
│       │   ├── sqlEngine.js       # executeQuery(): runs the tree
│       │   ├── dataQuality.js     # runQualityChecks() + detectors (source of truth)
│       │   ├── columnProfile.js   # Column roles (ID, date, currency, ...) with a reason
│       │   ├── joinKeys.js        # suggestJoinKeys() between two tables
│       │   ├── refinements.js     # Follow-up chips, made by editing the syntax tree
│       │   ├── queryEntry.js      # History entries, default chart, SQL-or-English check
│       │   ├── sampleData.js      # Built-in orders + customers CSVs, TOUR_QUESTIONS
│       │   ├── issueRanking.js    # rankIssues() + column usage extraction
│       │   ├── aiPayload.js       # Exactly what the AI features send
│       │   ├── insightsAnswer.js  # Keeps only the parts of the AI's report the page can show
│       │   ├── openCsv.js         # File → dataset, through datasetWorker.js
│       │   ├── datasetWorker.js   # Runs the pipeline off the main thread
│       │   ├── plotly.js          # Loads the chart library on first use
│       │   ├── issueText.js       # plainIssue(): title, reason and mark of an issue in plain words
│       │   ├── issueView.js       # The rows and marks of an issue, from the checks' own rules
│       │   ├── ink.js             # The red pen: SVG paths for each kind of mark
│       │   ├── askBox.js          # boxMode(): where the typed text will go. sqlHelp(): how to fix SQL
│       │   ├── starters.js        # Ready-made questions for any file
│       │   ├── answerView.js      # Big figures, chart beside the table, or table first
│       │   ├── chart.js           # Query result → Plotly input, in the app's look
│       │   ├── distribution.js    # Small drawings on the Data page: histogram(), topNames()
│       │   ├── homeSample.json    # Output for the sample, shown on the first page
│       │   └── reportExport.js    # report generator + download utility
│       ├── styles/
│       │   ├── base.css           # Fonts, colours, reset, app shell and shared classes
│       │   ├── home.css, problems.css, data.css, ask.css, summary.css   # One per page
│       │   └── theme.js           # The same colours for Plotly
│       └── components/
│           ├── routing/RequireData.jsx
│           ├── layout/ TopBar.jsx, FileDrop.jsx (the only file input, drops anywhere), ReadingStrip.jsx, Footer.jsx, Logo.jsx
│           ├── home/ HomePage.jsx, SampleSheet.jsx, ProblemSlip.jsx, RegionStory.jsx, AskSample.jsx, useHome.js
│           ├── problems/ ProblemsPage.jsx, ProblemList.jsx, OpenProblem.jsx, NothingToMark.jsx, CountBars.jsx
│           ├── data/ DataPage.jsx, Columns.jsx, Averages.jsx, SecondFile.jsx
│           ├── query/ QueryPage.jsx, QueryInput.jsx, QuestionStrip.jsx, Answer.jsx, QueryHistory.jsx, Troubles.jsx
│           ├── insights/ InsightsPage.jsx, MarkedList.jsx, AiReport.jsx
│           └── common/ MarkedTable.jsx, Ink.jsx, Grade.jsx, Chart.jsx, SqlBlock.jsx, Switch.jsx, WhatIsSent.jsx, NextStep.jsx,
│                       HowItWasRead.jsx (FileNotes, SplitBy), AiNotice.jsx, PenLoader.jsx, PageMessage.jsx, ErrorBanner.jsx, ErrorBoundary.jsx
├── server/                        # Express proxy for Gemini
│   ├── package.json
│   └── src/
│       ├── index.js               # Reads the environment, starts the server
│       ├── app.js                 # Express app: CORS, origin check, rate limit, POST /api/query + /api/insights
│       ├── askGemini.js           # Calls Gemini. Shared with the Netlify function
│       └── prompts.js             # Checks the input and writes the prompts. Shared too
├── README.md
├── LICENSE
├── render.yaml
├── netlify.toml
├── netlify/functions/gemini.mjs    # The same API on Netlify
├── .env.example                   # For server/.env and client/.env
├── CHAT_BRAINSTORM.md             # Consolidated brainstorm notes
└── PROJECT_STATE.md               # (this file)
```

---

## What has been developed so far (features)

### Core system pipeline (deterministic)

**Upload → decode → parse → infer → quality → store in context** (the middle steps run in a Web Worker)

- **Pipeline**: `client/src/lib/dataset.js` (`buildDataset`)
- **CSV parsing**: `client/src/lib/csvParser.js`
- **Schema inference**: `client/src/lib/schemaInference.js`
  - infers per-column types (number/string/date) from the first 1,000 values; formats are listed in `values.js`
- **Reading choices**: whenever the file needed interpreting, `dataset.notes` says how, and `FileNotes` shows it
  - rule: a cell is rewritten only on clear evidence. Otherwise it stays as it is, and a note or an issue says so
  - delimiter: the one that splits the first 20 rows most evenly. A comma loses a tie, because it also turns up inside text and numbers, and a note names the other fit. "Split by" on the Data page (and on Problems when there is something to say) reads the same `File` again with the chosen one, which clears the history and the second table
  - rows longer than the header get `extra_1`... columns; long and short rows are quality issues with line numbers
  - day-first, dotted and dashed dates are rewritten as `2024-12-31` when a day above 12 proves the order. If nothing proves it, `03/04/2024` is read as month first without changing it, and `03.04.2024` stays text
  - dotted or dashed dates with a two-digit year look like versions (`1.1.10`) and part codes, so they need a date word in the column name and every value to fit
  - a column with both orders stays text and gets a `mixed_date_order` issue
  - commas in numbers (`numberStyle.js`): a column that fits only one style (`2,5` or `1,234.50`) is converted to `2.5` or `1234.50`. A column that fits both (`1,125`) follows the file's other columns, and in a comma file means thousands. Otherwise it stays text. `101,201` could be a list, so it needs a money name or a clearer number in the column
  - `02139` keeps its column text if the name says ID, or most values start with 0 or have as many digits. A stray `0100` among numbers is a `leading_zero` issue instead.
  - `02139` sorts by value, but only equals the text `02139`, or the bare number 2139 in SQL. So joins on ZIP codes don't match `2139`
- **Data quality engine**: `client/src/lib/dataQuality.js`
  - runs automatically on upload
  - outputs a stable structure:
    - `{ issues: Issue[], score: number, summary: { total, high, medium, low, info, score } }`
  - the grade is 100, less 15 for each high, 7 for each medium and 3 for each low problem, and never below 0. `info` is good to know: no points off, and not in `total`. A column where nearly every value differs is `info`
  - within one severity the order is `KIND_ORDER`: what bends the results most comes first, blanks last
  - the cells a short row never had are part of its `short_rows` issue, and don't count as blanks too
- **Single source of truth**: `client/src/context/DataDocContext.jsx`
  - stores `columnProfile`, `secondTable`, `isSample`, `notes`, `csvData`, `columns`, `columnTypes` and `qualityReport`

### Query engine (secondary, still supported)

**NL input → Gemini → SQL JSON → custom SQL engine → results → history**

- **Input**: `queryPayload()` in `client/src/lib/aiPayload.js`; the prompt is written by `server/src/prompts.js`
- **Gemini network entrypoint**: `client/src/hooks/useGemini.js`
  - proxy-only: `POST /api/query` and `POST /api/insights`
  - uses optional `VITE_API_BASE_URL` to target API origin; otherwise uses relative `/api/*`
- **Direct SQL**: `runSql(sql, { question })` runs without the AI. SQL typed in the question box takes this path too
- **SQL execution**: `client/src/lib/sqlEngine.js`, see [SQL engine](#sql-engine)
- **History**: `useQueryEngine` stores every run in `queryHistory` and manages `activeQueryIdx`

### SQL engine

`executeQuery(rows, columns, query, { tables })` returns `{ rows, columns, sourceColumns }`. The main table is called `data`.

- **Supported**: `SELECT [DISTINCT]`, aliases, `COUNT/SUM/AVG/MIN/MAX` (with `DISTINCT`), arithmetic, `WHERE` with `AND/OR/NOT/()`, comparisons, `LIKE`, `IN`, `BETWEEN`, `IS [NOT] NULL`, `GROUP BY`, `HAVING`, `ORDER BY`, `LIMIT/OFFSET`, one `INNER JOIN` on equal columns, `"quoted names"`, and the functions in `FUNCTIONS` in `sqlParser.js`
- **Not supported** (clear error): `CASE`, subqueries, `WITH`, `UNION`, window functions, outer joins, more than one join
- Empty cells and the text `null` are NULL. NULL never matches a comparison, and sorts last
- Column names and text comparisons ignore case. `GROUP BY` and `DISTINCT` don't
- Text in a number column is skipped by `SUM` and `AVG`
- `$5` and `€5` are never equal, and can't be ordered by `<` or `>`. Both equal the bare number 5
- `MIN` and `MAX` return codes such as `00501` as written. `sourceColumns` in the result says which column a value came from, so `MAX(year) AS y` still shows as a year
- Calculations keep full precision; values are rounded to 15 digits only when compared, grouped or shown
- The grammar is described to the AI in `server/src/prompts.js`. Change both together (`aiPayload.test.js` checks the function list)

### Sample data, column profile, chips and joins

- `loadSample()` opens 204 orders with planted problems of every issue type, plus 40 customers. `TOUR_QUESTIONS` carry their own SQL, so they work without an AI key
- `QuestionStrip` shows them on the Ask page, or `getStarters()` for other files. A question counts as done when its SQL is in the history, so there is no separate progress state
- The Data page shows `columnProfile` and the second file with `joinSuggestions`. The Ask page shows `refinements` as follow-ups. All are rules, not AI

### When the AI fails

`useGemini` turns every failure (no proxy, an HTML page instead of JSON, 429, timeout, unreadable answer) into an `AiError` with a message for the user. The context keeps it in `aiError`, apart from `error`, with `aiErrorPage`, so only the page that asked (Ask or Summary) shows it, through `AiNotice`. Opening a new file aborts a running insights request and drops its answer.

### Summary (`/insights`)

- The page shows the quality results at once. The AI summary is asked for with a button, which says what will be sent
- `rankIssues()` puts the issues in order (severity, columns used in queries, share of rows). One request returns the summary plus advice for the top three
- `cleanInsights()` keeps the parts with the right shape and matches the advice to its issue, which is where the page shows it. A suggested question runs when pressed

### Problems page (`/explore`)

- Shows the `qualityReport`; it computes no quality itself. `plainIssue()` gives the words, `viewIssue()` the rows with their marks
- "The rows" runs `issue.viewSql` and the cleaned view ("Without them", "Repeats removed", "Spellings joined") runs `issue.sql`, in place and without entering the history. Both only read data
- "Edit in Ask" runs the query there, so it does enter the history

### Report export utility (pure utility)

- `client/src/lib/reportExport.js`
  - generates a Markdown report (columns, quality issues, query history with row counts, AI summary)
  - triggers a browser download (`exportReport`)

---

## Architecture (system-first)

### High-level component graph

```
           ┌─────────────────────────────┐
           │         React UI            │
           │ (Home/Problems/Data/Ask/..) │
           └──────────────┬──────────────┘
                          │ reads/writes via hooks
                          ▼
           ┌─────────────────────────────┐
           │        DataDocContext        │
           │  Single source of truth for │
           │  data + history + insights  │
           └──────────────┬──────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
┌──────────────┐  ┌────────────────┐  ┌───────────────────┐
│ CSV Pipeline │  │ Query Pipeline │  │ Debugging Insights │
│ useCsvParser │  │ useQueryEngine │  │ generateInsights() │
└──────┬───────┘  └──────┬─────────┘  └─────────┬─────────┘
       ▼                  ▼                      ▼
  lib/csvParser      lib/aiPayload           lib/issueRanking
  lib/schemaInfer    useGemini (proxy)       useGemini (proxy)
  lib/dataQuality    lib/sqlEngine
```

### Data flow rules (current)

- **Only `buildDataset` computes**:
  - `columns`, `rows`, `columnTypes`, `notes`, `qualityReport`, `columnProfile`
- **Only `useQueryEngine` executes**:
  - NL → SQL generation, `runSql`, `executeQuery` and `queryHistory` mutation
- **A new file resets** history, insights and the second table
- **Only `useGemini` talks to Gemini**:
  - there is exactly one network entrypoint, always via Express proxy
- `Averages` and the Problems page run queries themselves, since those don't belong in the history
- Other UI components are **view + navigation only**:
  - no quality recomputation
  - no schema inference duplication

---

## Tech stack (current)

### Frontend

- **React 18** + **Vite 5**
- **React Router v6**
- **Plotly.js** (`plotly.js-basic-dist-min`: bar, scatter/line and pie only) for charts, loaded when the browser is idle after a file opens, or when the first chart is drawn
- Plain CSS in `client/src/styles` (no Tailwind). Fonts come from `@fontsource` packages: Familjen Grotesk, Shantell Sans (handwriting), Spline Sans Mono (SQL)

### Backend (proxy)

- **Node.js** + **Express**
- **CORS and origin check** configured via `CLIENT_ORIGIN`. Requests with another origin, or none, get 403
- **express-rate-limit**: 30 requests a minute per visitor on `/api/*`. `TRUST_PROXY=1` (set in `render.yaml`) makes it see visitors behind Render's proxy
- Structured input only, checked and cut to size in `prompts.js`. This protects the quota; it is not authentication
- Gemini proxy routes:
  - `POST /api/query`
  - `POST /api/insights`

### AI provider

- Google Gemini via `generativelanguage.googleapis.com` from the server
  - Models are listed in `server/src/askGemini.js`, shared by the Express server and the Netlify function

---

## Tests

`npm test` at the repo root runs the client and server tests. Client tests (Vitest) sit next to the files in `client/src/lib`, plus `context/DataDocContext.test.jsx` for the hooks and `App.test.jsx` for the main flows through the pages (Testing Library, with the AI and Plotly faked). `server/test/api.test.js` (Node's own test runner) runs the Express app and the Netlify function against a fake Gemini. `.github/workflows/ci.yml` runs all tests and the build, with no secrets.

---

## Known operational notes

- **Vite dev port may change** if 5173 is already in use (Vite auto-chooses another port like 5174).
  - When that happens, server CORS must allow the chosen origin.
- **Server watcher limits**: the environment hit `EMFILE` errors with file watchers.
  - Running server without watch mode works reliably.

