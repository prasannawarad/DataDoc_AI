# AI Data Debugger (DataDoc AI)

DataDoc AI is an **AI-powered data debugging tool** that helps you **detect**, **explain**, and **fix** data quality issues before you start analysis.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_3.5_Flash--Lite-API-4285F4?logo=google&logoColor=white)
![Plotly](https://img.shields.io/badge/Plotly.js-Charting-3F4F75?logo=plotly&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

## Demo

Add a short GIF here later (upload → quality report → fix → query → export).

## Features

- **CSV upload**
- **Data quality profiling**
- **Issue detection + suggested fix SQL**
- **AI-powered insights + per-issue recommendations**
- **SQL query generation** (NL → SQL)
- **1-click report export** (`.md`)

## Architecture

Data stays client-side (CSV parsing + SQL execution). Gemini calls are proxied through an Express server to keep the API key off the frontend.

**Flow:**

CSV → Client Parser → SQL Engine (in-browser) → Gemini proxy → Gemini API → UI

The proxy is `server/src/askGemini.js`. The Express server uses it locally, and `netlify/functions/gemini.mjs` uses it on the live site.

## Setup

### Prerequisites

- Node.js 18+
- A [Gemini API key](https://aistudio.google.com/apikey) (server-side only)

### 1) Install

The repo root **`package.json` does not use npm workspaces**—each app has its own dependencies. Install the root helper, then install client and server:

```bash
# Root: installs `concurrently` (used by `npm run dev` at the repo root)
npm install

# Client + server dependencies
cd client && npm install && cd ../server && npm install
```

### 2) Add env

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

## Deploy

`netlify.toml` builds the page and its API function together, on one domain. In Netlify, link this repo and set `GEMINI_API_KEY` as an environment variable. Uploading `client/dist` by hand publishes the page without its API, so every AI feature fails.

## Known limitations

The free Gemini API tier limits requests per minute and per day. Insights generation makes up to **four sequential calls** (one base report plus up to three per-issue requests). If you see a **429** error, wait about **60 seconds** and use **Regenerate** on the insights page.

## Tech stack

- **Frontend**: React 18 + Vite, React Router, Plotly
- **Backend**: one Gemini proxy with rate limiting, run by Express locally and as a Netlify Function on the live site
- **AI**: Google Gemini 3.5 Flash-Lite, with Gemini 3.6 Flash as the backup

## License

MIT — see [LICENSE](LICENSE).

**Built by [Prasanna Warad](https://linkedin.com/in/prasannawarad)** · MS ITM @ UT Dallas
