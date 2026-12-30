# DataDoc AI — Current Project State (Layout, Architecture, Tech Stack)

This document describes the **current** state of the DataDoc AI codebase after the refactor + data-quality + proxy-only Gemini changes.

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
│       │   ├── useCsvParser.js    # Upload → parse → infer → qualityReport (one-time)
│       │   ├── useGemini.js       # ONLY Gemini entrypoint (proxy-only)
│       │   └── useQueryEngine.js  # NL → SQL → executeQuery → history
│       ├── lib/
│       │   ├── csvParser.js       # CSV parsing (quoted fields)
│       │   ├── schemaInference.js # inferColumnTypes + schemaDesc builder
│       │   ├── sqlEngine.js       # Custom SQL engine (runs the tree from sqlParser.js)
│       │   ├── dataQuality.js     # runQualityChecks() + detectors (source of truth)
│       │   ├── issueRanking.js    # rankIssues() + column usage extraction
│       │   ├── issueInsights.js   # buildIssueInsightPrompt() only (no network)
│       │   ├── gemini.js          # prompt templates only (no network)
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
│           │   ├── SchemaCard.jsx
│           │   ├── StatsGrid.jsx
│           │   ├── PreviewChart.jsx
│           │   └── DataQualityHub.jsx
│           ├── query/
│           │   ├── QueryPage.jsx
│           │   ├── QueryInput.jsx
│           │   ├── QueryHistory.jsx
│           │   ├── ResultsTable.jsx
│           │   └── ChartRenderer.jsx
│           ├── insights/
│           │   ├── InsightsPage.jsx
│           │   ├── DataQualityCard.jsx
│           │   ├── FindingsCard.jsx
│           │   └── SuggestedQueries.jsx
│           └── common/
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

- **CSV parsing**: `client/src/lib/csvParser.js`
- **Schema inference**: `client/src/lib/schemaInference.js`
  - infers per-column types (numeric/text/date)
  - builds a schema description string used in prompting (`schemaDesc`)
- **Data quality engine**: `client/src/lib/dataQuality.js`
  - runs automatically on upload
  - outputs a stable structure:
    - `{ issues: Issue[], score: number, summary: { total, high, medium, low, score } }`
- **Single source of truth**: `client/src/context/DataDocContext.jsx`
  - stores `csvData`, `columns`, `columnTypes`, `schemaDesc`, derived `schema`, and `qualityReport`

### Query engine (secondary, still supported)

**NL input → Gemini → SQL JSON → custom SQL engine → results → history**

- **Prompt template**: `client/src/lib/gemini.js` (`buildNlToSqlPrompt`)
- **Gemini network entrypoint**: `client/src/hooks/useGemini.js`
  - proxy-only: `POST /api/query` and `POST /api/insights`
  - uses optional `VITE_API_BASE_URL` to target API origin; otherwise uses relative `/api/*`
- **SQL execution**: `client/src/lib/sqlEngine.js` (custom engine; unchanged)
- **History**: `useQueryEngine` stores every run in `queryHistory` and manages `activeQueryIdx`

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
  - “Fix this →” navigates to `/query` and pre-fills SQL via `location.state.prefillSQL`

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

- **Only `useCsvParser` computes**:
  - `columns`, `rows`, `columnTypes`, `schemaDesc`, `qualityReport`
- **Only `useQueryEngine` executes**:
  - NL → SQL generation + `executeQuery` + `queryHistory` mutation
- **Only `useGemini` talks to Gemini**:
  - there is exactly one network entrypoint, always via Express proxy
- UI components are **view + navigation only**:
  - no quality recomputation
  - no schema inference duplication

---

## Tech stack (current)

### Frontend

- **React 18** + **Vite 5**
- **React Router v6**
- **Plotly.js** (`plotly.js-dist-min`) for charts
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

## Known operational notes

- **Vite dev port may change** if 5173 is already in use (Vite auto-chooses another port like 5174).
  - When that happens, server CORS must allow the chosen origin.
- **Server watcher limits**: the environment hit `EMFILE` errors with file watchers.
  - Running server without watch mode works reliably.

