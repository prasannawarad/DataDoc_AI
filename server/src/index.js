import "dotenv/config";
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT) || 3001;
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173,http://localhost:5174").split(",").map((s) => s.trim()).filter(Boolean);

createApp({
  apiKey: process.env.GEMINI_API_KEY,
  allowedOrigins,
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
}).listen(PORT, () => console.log(`DataDoc AI API listening on http://localhost:${PORT}`));
