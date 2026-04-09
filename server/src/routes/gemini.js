import { Router } from "express";

const GEMINI_MODEL = "gemini-2.0-flash";

async function generateFromGemini(apiKey, prompt, temperature) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature, maxOutputTokens: 2048 },
      }),
    }
  );
  const data = await res.json();
  if (data.error) {
    const err = new Error(data.error.message || "Gemini API error");
    err.status = res.ok ? 502 : res.status;
    throw err;
  }
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return text;
}

function createGeminiRouter({ apiKey } = {}) {
  const router = Router();

  async function handle(req, res) {
    try {
      const { prompt, temperature } = req.body || {};
      if (typeof prompt !== "string" || !prompt.trim()) {
        return res.status(400).json({ error: "Missing or invalid 'prompt' (non-empty string required)." });
      }
      const temp = typeof temperature === "number" && !Number.isNaN(temperature)
        ? Math.min(2, Math.max(0, temperature))
        : 0.3;

      const key = apiKey || process.env.GEMINI_API_KEY || "";
      if (!key) {
        return res.status(503).json({
          error: "Server is not configured with GEMINI_API_KEY.",
        });
      }

      const text = await generateFromGemini(key, prompt, temp);
      return res.json({ text });
    } catch (e) {
      const status = e.status || 502;
      return res.status(status).json({ error: e.message || "Gemini request failed" });
    }
  }

  router.post("/query", handle);
  router.post("/insights", handle);

  return router;
}

export { createGeminiRouter };
