import { useState, useCallback, useRef } from "react";
import { executeQuery } from "../lib/sqlEngine.js";
import { queryPayload } from "../lib/aiPayload.js";
import { AiError } from "./useGemini.js";
import { createEntry, looksLikeSql } from "../lib/queryEntry.js";

/** Runs SQL and AI questions, and keeps the history. */
export function useQueryEngine({
  csvData,
  columnTypes,
  columns,
  secondTable,
  callGeminiJson,
  setError,
  setAiError,
}) {
  const [nlQuery, setNlQuery] = useState("");
  const [queryHistory, setQueryHistory] = useState([]);
  const [activeQueryIdx, setActiveQueryIdx] = useState(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const session = useRef(0); // Goes up on every new file, so late AI answers are dropped.

  /** Throws if the SQL is wrong; otherwise adds the result to the history and returns the entry. */
  const execute = useCallback(
    (sql, details) => {
      const tables = secondTable ? { [secondTable.name]: secondTable } : {};
      const entry = createEntry({ ...details, sql, result: executeQuery(csvData, columns, sql, { tables }) });
      setQueryHistory((prev) => [entry, ...prev]);
      setActiveQueryIdx(0);
      return entry;
    },
    [csvData, columns, secondTable]
  );

  /** Runs SQL without the AI. Returns the history entry, or null after setting the error. */
  const runSql = useCallback(
    (sql, details = {}) => {
      if (!csvData) return null;
      setError("");
      setAiError("");
      try {
        return execute(sql, details);
      } catch (err) {
        setError(err.message);
        return null;
      }
    },
    [csvData, execute, setError, setAiError]
  );

  const submitQuery = useCallback(async () => {
    const question = nlQuery.trim();
    if (!question || !csvData || queryLoading) return;

    // SQL typed in the question box doesn't need the AI.
    if (looksLikeSql(question, ["data", ...(secondTable ? [secondTable.name] : [])])) {
      if (runSql(question)) setNlQuery("");
      return;
    }

    const startedIn = session.current;
    setQueryLoading(true);
    setError("");
    setAiError("");
    try {
      const parsed = await callGeminiJson(queryPayload(question, [{ name: "data", rows: csvData, columns, columnTypes }, secondTable].filter(Boolean)));
      if (session.current !== startedIn) return;
      if (!parsed || typeof parsed.sql !== "string" || !parsed.sql.trim()) {
        throw new Error("There was no SQL in it.");
      }
      execute(parsed.sql, {
        question,
        explanation: parsed.explanation,
        chart_type: parsed.chart_type,
        chart_config: parsed.chart_config,
      });
      setNlQuery("");
    } catch (err) {
      if (session.current !== startedIn) return;
      setAiError(err instanceof AiError ? err.message : `The AI's answer didn't work. ${err.message}`);
    } finally {
      if (session.current === startedIn) setQueryLoading(false);
    }
  }, [nlQuery, csvData, queryLoading, columns, columnTypes, secondTable, callGeminiJson, setError, setAiError, execute, runSql]);

  const resetQuerySession = useCallback(() => {
    session.current++;
    setQueryHistory([]);
    setActiveQueryIdx(null);
    setNlQuery("");
    setQueryLoading(false);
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
    runSql,
    resetQuerySession,
  };
}
