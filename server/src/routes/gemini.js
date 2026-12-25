import { Router } from "express";
import { askGemini } from "../askGemini.js";

function createGeminiRouter({ apiKey } = {}) {
  const router = Router();

  async function handle(req, res) {
    const { status, body } = await askGemini(req.body, apiKey || process.env.GEMINI_API_KEY || "");
    return res.status(status).json(body);
  }

  router.post("/query", handle);
  router.post("/insights", handle);

  return router;
}

export { createGeminiRouter };
