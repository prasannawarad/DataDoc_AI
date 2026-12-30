import { buildPrompt, InputError, temperatureFor } from "./prompts.js";

export const MAX_BODY_BYTES = 256 * 1024;

/**
 * The one place that calls Gemini. Used by the Express server (local development) and by the
 * Netlify function (the live site), so both behave the same.
 */

// Google often refuses for a few seconds when a model is busy, so the fast one gets four tries with growing
// pauses. The backup took 10 to 25 seconds in testing, so it comes last, but it has its own free quota.
const FAST = "gemini-3.5-flash-lite";
const TRIES = [[FAST, 0], [FAST, 1000], [FAST, 2000], [FAST, 4000], ["gemini-3.6-flash", 0]];
const TIMEOUT_MS = 25_000;

async function generate(apiKey, prompt, temperature) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let status;
  let usedUp;
  for (const [model, pause] of TRIES) {
    if (model === usedUp) continue; // A quota doesn't come back within seconds.
    if (pause) await new Promise((resolve) => setTimeout(resolve, pause));
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        // Every prompt asks for JSON.
        generationConfig: {
          temperature,
          maxOutputTokens: 4096,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: "low" }, // These are short, simple tasks.
        },
      }),
      signal,
    });
    const data = await res.json().catch(() => ({})); // A gateway error can be an HTML page.
    status = res.status;
    if (res.ok) {
      const text = (data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("");
      return text ? { status: 200, body: { text } } : { status: 502, body: { error: "The AI sent back an empty answer. Try again." } };
    }
    console.error("Gemini error:", model, status, data.error?.message);
    if (status === 429) usedUp = model;
    else if (status !== 503) break;
  }
  return status === 429
    ? { status, body: { error: "The free AI quota is used up for now. Wait a minute, or come back tomorrow." } }
    : { status: 502, body: { error: "The AI couldn't answer that. Try again in a moment." } };
}

/**
 * True if the request comes from one of our own pages. Browsers always send Origin with a POST.
 * A script can fake these headers, so this protects the quota from other websites, not from attackers.
 */
export function isFromOurSite({ origin, fetchSite }, allowedOrigins) {
  return origin ? allowedOrigins.includes(origin) : fetchSite === "same-origin";
}

/**
 * @param kind   "query" or "insights"
 * @param input  the request body, checked by buildPrompt()
 * @returns {Promise<{ status, body }>} the HTTP status and JSON body to reply with
 */
export async function askGemini(kind, input, apiKey) {
  let prompt;
  try {
    prompt = buildPrompt(kind, input);
  } catch (err) {
    if (err instanceof InputError) return { status: 400, body: { error: err.message } };
    throw err;
  }
  if (!apiKey) return { status: 503, body: { error: "Server is not configured with GEMINI_API_KEY." } };
  try {
    return await generate(apiKey, prompt, temperatureFor(kind));
  } catch (err) {
    console.error("Gemini request failed:", err.message);
    return err.name === "TimeoutError"
      ? { status: 504, body: { error: "The AI took too long to answer. Try again." } }
      : { status: 502, body: { error: "The server couldn't reach the AI. Try again in a moment." } };
  }
}
