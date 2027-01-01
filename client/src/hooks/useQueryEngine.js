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
  const draft = useRef(""); // What a suggested question pushed out of the box. It comes back after the answer.
  const request = useRef(null); // { question, controller } of the AI request in flight. An aborted one never answers.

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

  const dropRequest = useCallback(() => {
    request.current?.controller.abort();
    request.current = null;
    setQueryLoading(false);
  }, []);

  /**
   * Runs the text in the box, or the text given. It stays in the box until there is an answer. SQL runs even while the
   * AI works; a new question takes the place of the one it was working on.
   */
  const submitQuery = useCallback(async (text = nlQuery) => {
    const question = text.trim();
    if (!question || !csvData) return;

    // SQL typed in the question box doesn't need the AI.
    if (looksLikeSql(question, ["data", ...(secondTable ? [secondTable.name] : [])])) {
      if (runSql(question)) setNlQuery("");
      return;
    }

    if (request.current?.question === question) return;
    const inBox = nlQuery.trim();
    if (inBox === question) {
      if (question !== askedQuestion) draft.current = "";
    } else if (inBox !== askedQuestion || !draft.current) draft.current = nlQuery; // A second suggestion keeps the first draft.
    dropRequest();
    const controller = new AbortController();
    const { signal } = controller;
    request.current = { question, controller };
    const clearBox = () => {
      const before = draft.current;
      draft.current = "";
      setNlQuery((now) => (now.trim() === question ? before : now)); // Keep what was typed meanwhile.
    };
    setAskedQuestion(question);
    setQueryLoading(true);
    setError("");
    setAiError("");
    try {
      const parsed = await callGeminiJson(questionPayload(question), signal);
      if (signal.aborted) return;
      if (!parsed || typeof parsed.sql !== "string" || !parsed.sql.trim()) {
        throw new Error("There was no SQL in it.");
      }
      try {
        execute(parsed.sql, {
          question,
          explanation: parsed.explanation,
          chart_type: parsed.chart_type,
          chart_config: parsed.chart_config,
          byAi: true,
        });
        clearBox();
      } catch (err) {
        // The SQL is there, so it can be corrected like your own.
        setError(err.message);
        setFailedSql({ sql: parsed.sql, message: err.message, byAi: true });
      }
    } catch (err) {
      if (signal.aborted) return;
      setAiError(err instanceof AiError ? err.message : `The AI's answer didn't work. ${err.message}`);
    } finally {
      if (!signal.aborted) {
        request.current = null;
        setQueryLoading(false);
      }
    }
  }, [nlQuery, askedQuestion, csvData, secondTable, questionPayload, callGeminiJson, setError, setAiError, execute, runSql, dropRequest]);

  const resetQuerySession = useCallback(() => {
    dropRequest();
    draft.current = "";
    setFailedSql(null);
    setQueryHistory([]);
    setActiveQueryIdx(null);
    setNlQuery("");
  }, [dropRequest]);

  return {
    nlQuery,
    setNlQuery,
    queryHistory,
    setQueryHistory,
    activeQueryIdx,
    setActiveQueryIdx,
    queryLoading,
    askedQuestion,
    stopWaiting: dropRequest, // The question stays in the box.
    questionPayload,
    failedSql,
    submitQuery,
    runSql,
    resetQuerySession,
  };
}
