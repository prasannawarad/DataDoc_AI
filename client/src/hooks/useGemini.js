import { useCallback } from "react";

const TIMEOUT_MS = 60_000;

/** A failure whose message is written for the user. */
export class AiError extends Error {}

/** No key or no server, so trying again won't help. */
export const NOT_SET_UP = "AI isn't set up on this site.";
const UNREADABLE = "The AI's answer couldn't be read. Try again, or word it differently.";

function buildApiUrl(path) {
  return (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "") + path;
}

function parseJsonAnswer(text) {
  if (typeof text !== "string") throw new AiError(UNREADABLE);
  const inside = text.match(/\{[\s\S]*\}/); // The AI sometimes wraps its JSON in ``` or a sentence.
  try {
    return JSON.parse(inside[0]);
  } catch {
    throw new AiError(UNREADABLE);
  }
}

/** Null if it isn't JSON. */
function readJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The only place that talks to the AI, always through the proxy. Failures become an AiError. */
async function askProxy(path, payload, signal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let res;
  let text;
  try {
    res = await fetch(buildApiUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    text = await res.text();
  } catch {
    throw new AiError(timeout.aborted ? "The AI took too long to answer." : "The AI can't be reached right now.");
  }
  const body = readJson(text);
  // Without a proxy, a static host answers with its own page: with status 200, or 404 or 405.
  const isNoProxy = [404, 405].includes(res.status) || (res.ok && /^\s*</.test(text));
  if (res.status === 429) throw new AiError("The AI's free limit is used up for now. Wait a minute, or come back tomorrow.");
  if (res.ok && body?.text) return parseJsonAnswer(body.text);
  if (isNoProxy || /not configured/i.test(body?.error)) throw new AiError(NOT_SET_UP);
  if (res.ok && text.trim() && !body) throw new AiError(UNREADABLE);
  if (res.ok) throw new AiError("The AI sent back an empty answer. Try again.");
  if (body?.error) throw new AiError(body.error);
  if (res.status === 413) throw new AiError("That was too much to send to the AI at once.");
  throw new AiError("The AI can't be reached right now.");
}

export function useGemini() {
  const callGeminiJson = useCallback((payload, signal) => askProxy("/api/query", payload, signal), []);
  const callGeminiInsightsJson = useCallback((payload, signal) => askProxy("/api/insights", payload, signal), []);
  return { callGeminiJson, callGeminiInsightsJson };
}
