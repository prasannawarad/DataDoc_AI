import { useCallback } from "react";

function buildApiUrl(path) {
  const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  if (!base) return path;
  if (path.startsWith("http")) return path;
  return `${base}${path}`;
}

function safeParseGeminiJson(responseText) {
  try {
    const cleaned = responseText
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();
    return JSON.parse(cleaned);
  } catch {
    const match = responseText.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (match) {
      try {
        return JSON.parse(match[1]);
      } catch {
        // fall through
      }
    }
    console.error("JSON parse failed, returning raw text");
    return { text: responseText };
  }
}

async function proxyGenerate(path, prompt, temperature) {
  const url = buildApiUrl(path);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, temperature }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || `Request failed (${res.status})`);
    }
    return data.text || "";
  } catch (err) {
    if (err instanceof Error && err.message.includes("Failed to fetch")) {
      throw new Error(
        "Cannot reach the DataDoc server. Make sure the server is running on port 3001."
      );
    }
    throw err;
  }
}

/**
 * Gemini access: proxy-only mode via Express server.
 */
export function useGemini() {
  const callGemini = useCallback(
    async (prompt, temp = 0.3) => proxyGenerate("/api/query", prompt, temp),
    []
  );

  const callGeminiJson = useCallback(async (prompt, temp = 0.3) => {
    const responseText = await proxyGenerate("/api/query", prompt, temp);
    return safeParseGeminiJson(responseText);
  }, []);

  const callGeminiInsightsJson = useCallback(
    async (prompt, temp = 0.5, externalSignal = null) => {
      const url = buildApiUrl("/api/insights");

      let localController = null;
      let localTimeout = null;
      let signal = externalSignal;

      if (!signal) {
        localController = new AbortController();
        localTimeout = setTimeout(() => localController.abort(), 30_000);
        signal = localController.signal;
      }

      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, temperature: temp }),
          signal,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.error || data.message || `Insights request failed (${res.status})`
          );
        }

        if (data.text) {
          return safeParseGeminiJson(data.text);
        }

        return data;
      } finally {
        if (localTimeout) clearTimeout(localTimeout);
      }
    },
    []
  );

  const callGeminiInsights = useCallback(
    async (prompt, temp = 0.5, signal = null) => {
      const data = await callGeminiInsightsJson(prompt, temp, signal);
      return data?.text || "";
    },
    [callGeminiInsightsJson]
  );

  return { callGemini, callGeminiJson, callGeminiInsights, callGeminiInsightsJson };
}
