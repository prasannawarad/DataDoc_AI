import express from "express";
import cors from "cors";
import { rateLimit as createLimiter } from "express-rate-limit";
import { askGemini, isFromOurSite, MAX_BODY_BYTES } from "./askGemini.js";

/**
 * The local (or Render) API. netlify/functions/gemini.mjs is its twin on Netlify.
 * trustProxy: how many proxies sit in front. Leave it out when there are none, or a visitor could
 * dodge the rate limit by making up an X-Forwarded-For header.
 */
export function createApp({ apiKey, allowedOrigins, trustProxy, rateLimit = 30 }) {
  const app = express();
  app.disable("x-powered-by");
  if (trustProxy) app.set("trust proxy", trustProxy);
  app.use(cors({ origin: allowedOrigins }));
  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/api", (req, res, next) => {
    if (isFromOurSite({ origin: req.get("origin"), fetchSite: req.get("sec-fetch-site") }, allowedOrigins)) return next();
    res.status(403).json({ error: "Requests from other sites are not allowed." });
  });
  app.use(
    "/api",
    createLimiter({ windowMs: 60_000, limit: rateLimit, standardHeaders: true, legacyHeaders: false, message: { error: "Too many requests, try again shortly." } })
  );
  app.use(express.json({ limit: MAX_BODY_BYTES, strict: false }));
  for (const kind of ["query", "insights"]) {
    app.post(`/api/${kind}`, async (req, res) => {
      const { status, body } = await askGemini(kind, req.body, apiKey);
      res.status(status).json(body);
    });
  }

  app.use((err, _req, res, _next) => {
    if (err.type === "entity.too.large") return res.status(413).json({ error: "That request is too large." });
    if (err.status === 400) return res.status(400).json({ error: "The request isn't valid JSON." });
    console.error("Server error:", err.message);
    res.status(500).json({ error: "Something went wrong on the server." });
  });
  return app;
}
