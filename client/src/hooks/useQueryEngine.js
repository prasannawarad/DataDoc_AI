import { useState, useCallback } from "react";
import { executeQuery } from "../lib/sqlEngine.js";
import { buildNlToSqlPrompt } from "../lib/gemini.js";

/**
 * NL query state, history, and submit (original submitQuery flow).
 */
export function useQueryEngine({
  csvData,
  schemaDesc,
  columns,
  callGeminiJson,
  setError,
}) {
  const [nlQuery, setNlQuery] = useState("");
  const [queryHistory, setQueryHistory] = useState([]);
  const [activeQueryIdx, setActiveQueryIdx] = useState(null);
  const [queryLoading, setQueryLoading] = useState(false);

  const submitQuery = useCallback(async () => {
    if (!nlQuery.trim() || !csvData) return;
    setQueryLoading(true);
    setError("");

    try {
      // Query flow is strictly NL → SQL.
      const prompt = buildNlToSqlPrompt(schemaDesc, nlQuery.trim());
      const parsed = await callGeminiJson(prompt);
      if (!parsed || typeof parsed.sql !== "string" || !parsed.sql.trim()) {
        throw new SyntaxError("AI did not return valid JSON with a sql field.");
      }

      const result = executeQuery(csvData, columns, parsed.sql);

      const entry = {
        id: Date.now(),
        question: nlQuery.trim(),
        sql: parsed.sql,
        explanation: parsed.explanation,
        chart_type: parsed.chart_type,
        chart_config: parsed.chart_config,
        result,
        timestamp: new Date().toLocaleTimeString(),
      };

      setQueryHistory((prev) => [entry, ...prev]);
      setActiveQueryIdx(0);
      setNlQuery("");
    } catch (err) {
      console.error(err);
      if (err.message.includes("Only SELECT")) {
        setError("Query generation error: " + err.message);
      } else if (err instanceof SyntaxError) {
        setError("Failed to parse AI response. Try rephrasing your question.");
      } else {
        setError(err.message);
      }
    } finally {
      setQueryLoading(false);
    }
  }, [nlQuery, csvData, schemaDesc, callGeminiJson, setError, columns]);

  const resetQuerySession = useCallback(() => {
    setQueryHistory([]);
    setActiveQueryIdx(null);
    setNlQuery("");
  }, []);

  return {
    nlQuery,
    setNlQuery,
    queryHistory,
    setQueryHistory,
    activeQueryIdx,
    setActiveQueryIdx,
    queryLoading,
    submitQuery,
    resetQuerySession,
  };
}
