import { askGemini } from "../../server/src/askGemini.js";

const MAX_BODY_CHARS = 512 * 1024; // Same limit as the Express server.

/** The live site's API. Runs on the same domain as the page, so the browser needs no server address. */
export default async (req) => {
  const reply = (status, body) => Response.json(body, { status });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." });

  // Other websites can't spend this quota.
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return reply(403, { error: "Cross-origin requests are not allowed." });

  const raw = await req.text();
  if (raw.length > MAX_BODY_CHARS) return reply(413, { error: "That request is too large." });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "Invalid JSON body." });
  }
  const answer = await askGemini(body, process.env.GEMINI_API_KEY);
  return reply(answer.status, answer.body);
};

export const config = {
  path: ["/api/query", "/api/insights"],
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
