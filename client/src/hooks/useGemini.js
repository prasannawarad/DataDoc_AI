import { useCallback } from "react";

const TIMEOUT_MS = 60_000;

/** A failure whose message is written for the user. */
export class AiError extends Error {}

const NOT_SET_UP = "AI isn't set up on this site.";
const UNREADABLE = "The AI's answer couldn't be read. Try again, or word it differently.";

function buildApiUrl(path) {
  return (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "") + path;
}

function parseJsonAnswer(text) {
  const inside = text.match(/\{[\s\S]*\}/); // The AI sometimes wraps its JSON in ``` or a sentence.
  try {
    return JSON.parse(inside[0]);
  } catch {
    throw new AiError(UNREADABLE);
  }
}

/** The only place that talks to the AI, always through the proxy. Failures become an AiError. */
async function askProxy(path, prompt, temperature, signal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let res;
  let body;
  try {
    res = await fetch(buildApiUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, temperature }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    // Without a proxy, a static host answers with the app's own HTML page, so this is not JSON.
    body = await res.json().catch((err) => {
      if (err instanceof SyntaxError) return null;
      throw err;
    });
  } catch {
    throw new AiError(timeout.aborted ? "The AI took too long to answer." : "The AI can't be reached right now.");
  }
  if (res.status === 429) throw new AiError("The AI's free limit is used up for now. Wait a minute, or come back tomorrow.");
  if (res.ok && body?.text) return parseJsonAnswer(body.text);
  if (res.ok && body) throw new AiError("The AI sent back an empty answer. Try again.");
  if (/not configured/i.test(body?.error)) throw new AiError(NOT_SET_UP);
  if (body?.error) throw new AiError(body.error);
  if (res.status >= 500) throw new AiError("The AI can't be reached right now.");
  throw new AiError(NOT_SET_UP);
}

export function useGemini() {
  const callGeminiJson = useCallback((prompt, temperature = 0.3) => askProxy("/api/query", prompt, temperature), []);
  const callGeminiInsightsJson = useCallback(
    (prompt, temperature = 0.5, signal) => askProxy("/api/insights", prompt, temperature, signal),
    []
  );
  return { callGeminiJson, callGeminiInsightsJson };
}
