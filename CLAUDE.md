# DataDoc AI

A React app that opens a CSV in the browser, reports data quality problems, and runs SQL on it with an engine written for this project. Gemini can turn English into SQL and write a summary. Everything else must work without it.

`PROJECT_STATE.md` has the file map, the supported SQL and the data flow. Update it with any architecture change.

## Commands

```bash
npm install && npm install --prefix client && npm install --prefix server   # three separate installs, no workspaces
npm run dev      # client on :5173, Gemini proxy on :3001
npm test         # client (Vitest) and server (node --test), needs no key or network
npm run build    # client/dist
```

## Architecture

- `client/src/context/DataDocContext.jsx`: all app state, read with `useDataDoc()`
- `client/src/lib/dataset.js`: the only CSV pipeline (decode, parse, types, quality, profile), run in `datasetWorker.js`
- `client/src/lib/sqlParser.js` and `sqlEngine.js`: the SQL engine
- `client/src/hooks/useGemini.js`: the only code that calls the AI, through `POST /api/query` and `/api/insights`
- `client/src/lib/aiPayload.js`: exactly what is sent to the AI
- `client/src/components/`: one folder per page. Problems is `/explore`, Data `/data` (`data/`), Ask `/query` (`query/`), Summary `/insights` (`insights/`). `common/` has the shared parts: `MarkedTable`, `Ink`, `Chart`, `SqlBlock`
- `client/src/lib/issueText.js` (plain words for an issue) and `issueView.js` (its rows and marks)
- `client/src/styles/base.css`: colours, fonts and shared classes. Then one file per page with its own prefix (`home-`, `pb-`, `data-`, `ask-`, `sum-`)
- `server/src/prompts.js` (prompts, input checks) and `askGemini.js` (models, retries): shared by Express (local) and `netlify/functions/gemini.mjs` (Netlify)

## Environment variables

All optional. Without them only the AI features stop working.

- `server/.env`: `GEMINI_API_KEY`, `PORT` (3001), `CLIENT_ORIGIN` (comma-separated page addresses, others get 403), `TRUST_PROXY` (only behind a proxy, 1 on Render)
- `client/.env`: `VITE_API_BASE_URL`, the proxy address. Empty means the same domain. Never put a key in a `VITE_` variable

## Gotchas

- The main table is always called `data` in SQL. The second is named after its file.
- The SQL grammar is described twice: in `sqlParser.js` and in the prompt in `server/src/prompts.js`. Change both.
- Never rewrite a cell on a guess. Convert only when the column's evidence is unambiguous (`numberStyle.js`, `findDateOrder()`); otherwise keep the text and tell the user in `notes` or an issue. `roundTrip.test.js` checks this. Prefer deleting a rule over adding one.
- `toNumber()` never accepts a comma. Columns are cleaned of them once, on load.
- `lib/values.js` decides what counts as missing, a number or a date. Don't write `Number(x)` or `x || ""` on a cell: blank would become 0, and 0 would become blank.
- The pages, footer and README state what is sent to the AI. Change them with `aiPayload.js`. The 60-column limit is in both `aiPayload.js` and `prompts.js`. Nothing may be sent before the user asks.
- `server/src/prompts.js` and `askGemini.js` must stay free of npm packages: the Netlify function bundles them.
- The origin check and rate limit protect the quota. They are not a login.
- `02139` sorts as a number but isn't equal to `2139` in joins. `$5` isn't equal to `€5`.
- The cleaned views ("Without them", "Repeats removed") only run another query. Nothing changes the loaded data, so don't label it as if it did.
- AI failures go to `aiError`, not `error`; `aiErrorPage` says which page asked. An SQL error is `error` plus `failedSql`, and the Ask page shows it beside the box. A host without the API answers `/api/*` with the app's HTML page, sometimes with status 200.
- The line under the Ask box uses `boxMode()` and "See exactly what is sent" uses the real payload builders, so they can't promise something else than what runs. Keep it that way.
- Colours mean something: red is a problem, yellow is "look here", blue is an answer, ink is the user's data. Handwriting (`--hand`) is for grades, marks and step numbers only.
- Issue severity `info` is "Good to know": listed, sent and reported, but no points off and not in `summary.total`. Count problems with `summary.total`, not `issues.length`.
- `dataQuality.js` orders issues for the page, `rankIssues()` for the AI. Advice is matched by the object, not by its place on the page.
- `description` on an issue is technical and goes to the AI and the report. On screen use `plainIssue()`.
- Charts use the basic Plotly build (bar, scatter, pie). It loads with a script tag because Chrome won't retry a failed `import()`.
- The first page shows real output for the sample from `lib/homeSample.json`, so nothing runs before it paints. `homeSample.test.js` fails when that drifts and says how to write it again.
- The ready-made questions on Ask count as done when their exact SQL is in the history.

## What does not exist

- No browser tests
- No linter, no TypeScript, no Tailwind
- No saved state: a page reload loses the file and the history
- No outer joins, subqueries, `CASE` or window functions in the SQL engine
