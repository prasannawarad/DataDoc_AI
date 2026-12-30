import { askGemini, isFromOurSite, MAX_BODY_BYTES } from "../../server/src/askGemini.js";

/** The API on Netlify. Runs on the same domain as the page, so the browser needs no server address. */
export default async (req) => {
  const reply = (status, body) => Response.json(body, { status });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." });

  const { origin, pathname } = new URL(req.url);
  if (!isFromOurSite({ origin: req.headers.get("origin"), fetchSite: req.headers.get("sec-fetch-site") }, [origin])) {
    return reply(403, { error: "Requests from other sites are not allowed." });
  }

  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return reply(413, { error: "That request is too large." });
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return reply(400, { error: "The request isn't valid JSON." });
  }
  const { status, body } = await askGemini(pathname.endsWith("/insights") ? "insights" : "query", input, process.env.GEMINI_API_KEY);
  return reply(status, body);
};

export const config = {
  path: ["/api/query", "/api/insights"],
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
