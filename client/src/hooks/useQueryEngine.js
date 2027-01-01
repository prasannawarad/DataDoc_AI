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
  const [askedQuestion, setAskedQuestion] = useState(""); // What the AI is working on. The box may hold something newer.
  const [failedSql, setFailedSql] = useState(null); // { sql, message } of the last SQL that didn't run.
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
        setFailedSql({ sql, message: err.message });
        return null;
      }
    },
    [csvData, execute, setError, setAiError]
  );

  /** What a question sends to the AI. The Ask page can show it. */
  const questionPayload = useCallback(
    (question) => queryPayload(question, [{ name: "data", rows: csvData, columns, columnTypes }, secondTable].filter(Boolean)),
    [csvData, columns, columnTypes, secondTable]
  );

  /** Runs the text in the box, or the text given. It stays in the box until there is an answer. */
  const submitQuery = useCallback(async (text = nlQuery) => {
    const question = text.trim();
    if (!question || !csvData || queryLoading) return;

    // SQL typed in the question box doesn't need the AI.
    if (looksLikeSql(question, ["data", ...(secondTable ? [secondTable.name] : [])])) {
      if (runSql(question)) setNlQuery("");
      return;
    }

    const startedIn = session.current;
    const clearBox = () => setNlQuery((now) => (now.trim() === question ? "" : now)); // Keep what was typed meanwhile.
    setAskedQuestion(question);
    setQueryLoading(true);
    setError("");
    setAiError("");
    try {
      const parsed = await callGeminiJson(questionPayload(question));
      if (session.current !== startedIn) return;
      if (!parsed || typeof parsed.sql !== "string" || !parsed.sql.trim()) {
        throw new Error("There was no SQL in it.");
      }
      execute(parsed.sql, {
        question,
        explanation: parsed.explanation,
        chart_type: parsed.chart_type,
        chart_config: parsed.chart_config,
        byAi: true,
      });
      clearBox();
    } catch (err) {
      if (session.current !== startedIn) return;
      setAiError(err instanceof AiError ? err.message : `The AI's answer didn't work. ${err.message}`);
    } finally {
      if (session.current === startedIn) setQueryLoading(false);
    }
  }, [nlQuery, csvData, queryLoading, secondTable, questionPayload, callGeminiJson, setError, setAiError, execute, runSql]);

  /** Stops waiting for the AI. Its answer is dropped, and the question stays in the box. */
  const stopWaiting = useCallback(() => {
    session.current++;
    setQueryLoading(false);
  }, []);

  const resetQuerySession = useCallback(() => {
    session.current++;
    setFailedSql(null);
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
    askedQuestion,
    stopWaiting,
    questionPayload,
    failedSql,
    submitQuery,
    runSql,
    resetQuerySession,
  };
}
