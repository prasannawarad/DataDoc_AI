import "dotenv/config";
import express from "express";
import cors from "cors";
import { geminiRateLimiter } from "./middleware/rateLimit.js";
import { createGeminiRouter } from "./routes/gemini.js";

const PORT = Number(process.env.PORT) || 3001;
const apiKey = process.env.GEMINI_API_KEY || "";

const rawOrigins = process.env.CLIENT_ORIGIN || "http://localhost:5173,http://localhost:5174";
const allowedOrigins = rawOrigins.split(",").map(s => s.trim()).filter(Boolean);

const app = express();
app.use(express.json({ limit: "512kb" }));

app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true,
  })
);

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

const geminiRouter = createGeminiRouter({ apiKey });
app.use("/api", geminiRateLimiter, geminiRouter);

app.use((err, _req, res, _next) => {
  return res.status(500).json({ error: err.message || "Internal error" });
});

app.listen(PORT, () => {
  console.log(`DataDoc AI API listening on http://localhost:${PORT}`);
});
