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
│       ├── App.jsx                # Router: /, /explore, /query, /insights
│       ├── main.jsx               # React entry, imports globals.css
│       ├── constants.js           # Routes constants
│       ├── context/
│       │   └── DataDocContext.jsx # Single source of truth for data pipeline + query state
│       ├── hooks/
│       │   ├── useCsvParser.js    # Upload/drop → buildDataset()
│       │   ├── useSecondTable.js  # Optional second CSV + join suggestions
│       │   ├── useGemini.js       # ONLY Gemini entrypoint (proxy-only)
│       │   └── useQueryEngine.js  # runSql (no AI), NL → SQL, history
│       ├── lib/
│       │   ├── values.js          # Missing / number / date rules shared by everything below
│       │   ├── csvParser.js       # CSV parsing (quotes, newlines in cells, CRLF, BOM, header names)
│       │   ├── schemaInference.js # inferColumnTypes + schemaDesc builder
│       │   ├── dataset.js         # buildDataset(): the whole CSV → profile pipeline
│       │   ├── sqlParser.js       # SQL text ⇄ syntax tree
│       │   ├── sqlEngine.js       # executeQuery(): runs the tree
│       │   ├── dataQuality.js     # runQualityChecks() + detectors (source of truth)
│       │   ├── columnProfile.js   # Column roles (ID, date, currency, ...) with a reason
│       │   ├── joinKeys.js        # suggestJoinKeys() between two tables
│       │   ├── refinements.js     # Follow-up chips, made by editing the syntax tree
│       │   ├── queryEntry.js      # History entries, default chart, SQL-or-English check
│       │   ├── sampleData.js      # Built-in orders + customers CSVs, TOUR_QUESTIONS
│       │   ├── issueRanking.js    # rankIssues() + column usage extraction
│       │   ├── issueInsights.js   # buildIssueInsightPrompt() only (no network)
│       │   ├── gemini.js          # prompt templates only (no network)
│       │   ├── insightsAnswer.js  # Keeps only the parts of the AI's report the page can show
│       │   ├── csvFile.js         # Error text for files that aren't CSV
│       │   ├── plotly.js          # Loads the chart library on first use
│       │   └── reportExport.js    # report generator + download utility
│       ├── styles/
│       │   ├── globals.css        # Dark theme + CSS variables (plus token aliases for quality UI)
│       │   └── theme.js           # Plotly palette tokens
│       └── components/
│           ├── routing/RequireData.jsx
│           ├── layout/
│           │   ├── Navbar.jsx
│           │   └── Footer.jsx
│           ├── upload/UploadPage.jsx
│           ├── explore/
│           │   ├── ExplorePage.jsx
│           │   ├── ColumnProfileCards.jsx
│           │   ├── SecondTablePanel.jsx
│           │   ├── StatsGrid.jsx
│           │   ├── PreviewChart.jsx
│           │   └── DataQualityHub.jsx
│           ├── query/
│           │   ├── QueryPage.jsx
│           │   ├── TourPanel.jsx
│           │   ├── QueryInput.jsx
│           │   ├── RefinementChips.jsx
│           │   ├── QueryHistory.jsx
│           │   ├── ResultsTable.jsx
│           │   └── ChartRenderer.jsx
│           ├── insights/
│           │   ├── InsightsPage.jsx
│           │   ├── DataQualityCard.jsx
│           │   ├── FindingsCard.jsx
│           │   └── SuggestedQueries.jsx
│           └── common/
│               ├── AiNotice.jsx
│               ├── DataTable.jsx
│               ├── ErrorBanner.jsx
│               └── LoadingDots.jsx
├── server/                        # Express proxy for Gemini
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── index.js               # Express app, CORS, rate limit, /api routes
│       ├── middleware/rateLimit.js
│       └── routes/gemini.js       # POST /api/query + /api/insights
├── README.md
├── LICENSE
├── render.yaml
├── vercel.json
├── CHAT_BRAINSTORM.md             # Consolidated brainstorm notes
└── PROJECT_STATE.md               # (this file)
```

---

## What has been developed so far (features)

### Core system pipeline (deterministic)

**Upload → parse → infer → quality → store in context**

- **Pipeline**: `client/src/lib/dataset.js` (`buildDataset`)
- **CSV parsing**: `client/src/lib/csvParser.js`
- **Schema inference**: `client/src/lib/schemaInference.js`
  - infers per-column types (number/string/date) from the first 50 rows; date formats are listed in `values.js`, and slash dates are read as month/day/year
  - builds a schema description string used in prompting (`schemaDesc`)
- **Data quality engine**: `client/src/lib/dataQuality.js`
  - runs automatically on upload
  - outputs a stable structure:
    - `{ issues: Issue[], score: number, summary: { total, high, medium, low, score } }`
- **Single source of truth**: `client/src/context/DataDocContext.jsx`
  - stores `columnProfile`, `secondTable`, `isSample`, `csvData`, `columns`, `columnTypes`, `schemaDesc`, derived `schema`, and `qualityReport`

### Query engine (secondary, still supported)

**NL input → Gemini → SQL JSON → custom SQL engine → results → history**

- **Prompt template**: `client/src/lib/gemini.js` (`buildNlToSqlPrompt`)
- **Gemini network entrypoint**: `client/src/hooks/useGemini.js`
  - proxy-only: `POST /api/query` and `POST /api/insights`
  - uses optional `VITE_API_BASE_URL` to target API origin; otherwise uses relative `/api/*`
- **Direct SQL**: `runSql(sql, { question })` runs without the AI. SQL typed in the question box takes this path too
- **SQL execution**: `client/src/lib/sqlEngine.js`, see [SQL engine](#sql-engine)
- **History**: `useQueryEngine` stores every run in `queryHistory` and manages `activeQueryIdx`

### SQL engine

`executeQuery(rows, columns, query, { tables })` returns `{ rows, columns }`. The main table is called `data`.

- **Supported**: `SELECT [DISTINCT]`, aliases, `COUNT/SUM/AVG/MIN/MAX` (with `DISTINCT`), arithmetic, `WHERE` with `AND/OR/NOT/()`, comparisons, `LIKE`, `IN`, `BETWEEN`, `IS [NOT] NULL`, `GROUP BY`, `HAVING`, `ORDER BY`, `LIMIT/OFFSET`, one `INNER JOIN` on equal columns, `"quoted names"`, and the functions in `FUNCTIONS` in `sqlParser.js`
- **Not supported** (clear error): `CASE`, subqueries, `WITH`, `UNION`, window functions, outer joins, more than one join
- Empty cells and the text `null` are NULL. NULL never matches a comparison, and sorts last
- Column names and text comparisons ignore case. `GROUP BY` and `DISTINCT` don't
- Text in a number column is skipped by `SUM` and `AVG`
- The grammar is described to the AI in `buildNlToSqlPrompt` (`lib/gemini.js`). Change both together

### Sample data, column profile, chips and joins

- `loadSample()` opens 204 orders with planted problems of every issue type, plus 40 customers. `TOUR_QUESTIONS` carry their own SQL, so they work without an AI key
- `TourPanel` shows the tour on the Query page. A step counts as done when its SQL is in the history, so there is no separate progress state
- Explore shows `columnProfile` and the second table with `joinSuggestions`. The Query page shows `refinements` as chips. All are rules, not AI

### When the AI fails

`useGemini` turns every failure (no proxy, an HTML page instead of JSON, 429, timeout, unreadable answer) into an `AiError` with a message for the user. The context keeps it in `aiError`, apart from `error`, and `AiNotice` shows it on the Query and Insights pages. Opening a new file aborts a running insights request and drops its answer.

### Data debugging (quality-first) Insights flow

Insights generation now incorporates system quality output:

- **Issue prioritization**: `client/src/lib/issueRanking.js`
  - ranks by severity, query-column usage, and percent impact where available
- **Per-issue explanations**:
  - prompt builder: `client/src/lib/issueInsights.js` (`buildIssueInsightPrompt`)
  - executed through the single Gemini entrypoint (`callGeminiInsights`)
- **Debugging-first insights prompt**:
  - `client/src/lib/gemini.js` (`buildDebuggingInsightsPrompt`)
- **Context stores enriched insights**:
  - adds `quality`, `ranked_issues`, `issue_insights` into the `insights` object

### Data Quality Hub UI (viewer-only)

- `client/src/components/explore/DataQualityHub.jsx`
  - **does not compute quality**
  - displays the `qualityReport` produced by the system
  - "Show rows" runs `issue.viewSql` and "Show fix" runs `issue.sql`, then the page opens `/query` with the result. Both only read data

### Report export utility (pure utility)

- `client/src/lib/reportExport.js`
  - generates a Markdown report (schema + quality issues + query history + insights text)
  - triggers a browser download (`exportReport`)

---

## Architecture (system-first)

### High-level component graph

```
           ┌─────────────────────────────┐
           │         React UI            │
           │ (Upload/Explore/Query/etc.) │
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
  lib/csvParser      lib/gemini prompts      lib/issueRanking
  lib/schemaInfer    useGemini (proxy)       lib/issueInsights prompts
  lib/dataQuality    lib/sqlEngine           useGemini (proxy)
```

### Data flow rules (current)

- **Only `buildDataset` computes**:
  - `columns`, `rows`, `columnTypes`, `schemaDesc`, `qualityReport`, `columnProfile`
- **Only `useQueryEngine` executes**:
  - NL → SQL generation, `runSql`, `executeQuery` and `queryHistory` mutation
- **A new file resets** history, insights and the second table
- **Only `useGemini` talks to Gemini**:
  - there is exactly one network entrypoint, always via Express proxy
- `PreviewChart` calls `executeQuery` itself, since its averages don't belong in the history
- Other UI components are **view + navigation only**:
  - no quality recomputation
  - no schema inference duplication

---

## Tech stack (current)

### Frontend

- **React 18** + **Vite 5**
- **React Router v6**
- **Plotly.js** (`plotly.js-basic-dist-min`: bar, scatter/line and pie only) for charts, loaded when the first chart is drawn
- Custom CSS (dark theme) in `globals.css` (no Tailwind)

### Backend (proxy)

- **Node.js** + **Express**
- **CORS** configured via `CLIENT_ORIGIN`
- **express-rate-limit**: 30 req/min on `/api/*`
- Gemini proxy routes:
  - `POST /api/query`
  - `POST /api/insights`

### AI provider

- Google Gemini via `generativelanguage.googleapis.com` from the server
  - Models are listed in `server/src/askGemini.js`, shared by the Express server and the Netlify function

---

## Tests

`npm test` at the repo root (or in `client/`) runs Vitest. Tests sit next to the files in `client/src/lib`, plus `context/DataDocContext.test.jsx` for the hooks and `App.test.jsx` for the main flows through the pages (Testing Library, with the AI and Plotly faked). The Express server and the Netlify function have no tests. `.github/workflows/ci.yml` runs the tests and the build, with no secrets.

---

## Known operational notes

- **Vite dev port may change** if 5173 is already in use (Vite auto-chooses another port like 5174).
  - When that happens, server CORS must allow the chosen origin.
- **Server watcher limits**: the environment hit `EMFILE` errors with file watchers.
  - Running server without watch mode works reliably.

