import {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { AiError, useGemini } from "../hooks/useGemini.js";
import { useQueryEngine } from "../hooks/useQueryEngine.js";
import { useCsvParser } from "../hooks/useCsvParser.js";
import { useSecondTable } from "../hooks/useSecondTable.js";
import { buildDataset, tableNameFromFile } from "../lib/dataset.js";
import { getRefinements } from "../lib/refinements.js";
import {
  getSampleCustomersCsv,
  getSampleOrdersCsv,
  SAMPLE_CUSTOMERS_FILE_NAME,
  SAMPLE_FILE_NAME,
} from "../lib/sampleData.js";
import { buildInsightsPrompt, buildDebuggingInsightsPrompt } from "../lib/gemini.js";
import { rankIssues, getColumnsUsedInQueries } from "../lib/issueRanking.js";
import { buildIssueInsightPrompt } from "../lib/issueInsights.js";

const DataDocContext = createContext(null);

const NO_DATA = {
  csvData: null, // rows[]
  columns: [],
  columnTypes: {},
  schemaDesc: "",
  fileName: "",
  qualityReport: null,
  columnProfile: [],
  isSample: false,
};

export function useDataDoc() {
  const ctx = useContext(DataDocContext);
  if (!ctx) {
    throw new Error("useDataDoc must be used within DataDocProvider");
  }
  return ctx;
}

export function DataDocProvider({ children }) {
  const [context, setContext] = useState(NO_DATA);

  const csvData = context.csvData;
  const columns = context.columns;
  const columnTypes = context.columnTypes;
  const schemaDesc = context.schemaDesc;
  const fileName = context.fileName;
  const qualityReport = context.qualityReport;
  const { columnProfile, isSample } = context;

  // ✅ FIRST define schema (safe to reference anywhere below)
  const schema = { columns, columnTypes };

  const [exploreChart, setExploreChart] = useState(null);

  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsBootKey, setInsightsBootKey] = useState(0);

  const [error, setError] = useState("");
  const [aiError, setAiError] = useState(""); // Kept apart from `error`: everything but the AI still works.
  const [tourOpen, setTourOpen] = useState(false);

  const queryInputRef = useRef(null);

  const { callGeminiJson, callGeminiInsightsJson } = useGemini();

  const insightsRequest = useRef(null); // The AbortController of the insights request in flight.

  const resetQueryAndCharts = useCallback(() => {
    insightsRequest.current?.abort();
    insightsRequest.current = null;
    setInsightsLoading(false);
    setInsights(null);
    setExploreChart(null);
  }, []);

  const { secondTable, addSecondTable, clearSecondTable, replaceSecondTable, joinSuggestions } =
    useSecondTable({ csvData, columns, setError });

  const {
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
  } = useQueryEngine({
    csvData,
    columns,
    secondTable,
    schemaDesc,
    callGeminiJson,
    setError,
    setAiError,
  });

  /** Clears everything that belonged to the previous file. */
  const resetDataSession = useCallback(() => {
    resetQuerySession();
    resetQueryAndCharts();
    clearSecondTable();
    setError("");
    setAiError("");
  }, [resetQuerySession, resetQueryAndCharts, clearSecondTable]);

  const openDataset = useCallback(
    (dataset, { isSample = false } = {}) => {
      resetDataSession();
      setInsightsBootKey((k) => k + 1);
      setContext({
        csvData: dataset.rows,
        columns: dataset.columns,
        columnTypes: dataset.columnTypes,
        schemaDesc: dataset.schemaDesc,
        fileName: dataset.fileName,
        qualityReport: dataset.qualityReport,
        columnProfile: dataset.columnProfile,
        isSample,
      });
    },
    [resetDataSession]
  );

  const { fileInputRef, handleFileUpload, handleDrop } = useCsvParser({
    onDataset: openDataset,
    onError: setError,
  });

  const restoreSampleCustomers = useCallback(() => {
    replaceSecondTable(
      buildDataset(getSampleCustomersCsv(), SAMPLE_CUSTOMERS_FILE_NAME, tableNameFromFile(SAMPLE_CUSTOMERS_FILE_NAME))
    );
  }, [replaceSecondTable]);

  /** Opens the built-in orders with the customers table beside them. The caller navigates. */
  const loadSample = useCallback(() => {
    openDataset(buildDataset(getSampleOrdersCsv(), SAMPLE_FILE_NAME), { isSample: true });
    restoreSampleCustomers();
    setTourOpen(true);
  }, [openDataset, restoreSampleCustomers]);

  const generateInsights = useCallback(async () => {
    if (!csvData?.length || insightsRequest.current) return;

    const request = new AbortController();
    insightsRequest.current = request;
    const { signal } = request;
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    setInsightsLoading(true);
    setAiError("");
    try {
      const sampleRows = csvData.slice(0, 20);
      const columnsUsedInQueries = getColumnsUsedInQueries(queryHistory);
      const rankedIssues = rankIssues(qualityReport?.issues || [], { columnsUsedInQueries }).slice(0, 6);
      const prompt = qualityReport
        ? buildDebuggingInsightsPrompt({ schemaDesc, sampleRows, qualityReport, rankedIssues })
        : buildInsightsPrompt(schemaDesc, sampleRows);

      const baseInsights = await callGeminiInsightsJson(prompt, 0.5, signal);

      // One more request for each of the top issues, spaced out for the free limit.
      const perIssue = [];
      for (const issue of rankedIssues.slice(0, 3)) {
        await pause(1500);
        if (signal.aborted) return;
        try {
          const detail = await callGeminiInsightsJson(buildIssueInsightPrompt(issue, { columns, columnTypes }), 0.4, signal);
          perIssue.push({
            issue,
            explanation: detail.explanation || "",
            impact: detail.impact || "",
            recommendation: detail.recommendation || "",
          });
        } catch {
          break; // The main report is still worth showing, and the next request would likely fail too.
        }
      }
      if (signal.aborted) return;

      setInsights({
        ...baseInsights,
        quality: qualityReport || null,
        ranked_issues: rankedIssues,
        issue_insights: perIssue,
      });
    } catch (err) {
      if (!signal.aborted) setAiError(err instanceof AiError ? err.message : `The AI's answer didn't work. ${err.message}`);
    } finally {
      // After a new file, the flags belong to that file's request.
      if (insightsRequest.current === request) {
        insightsRequest.current = null;
        setInsightsLoading(false);
      }
    }
  }, [csvData, columns, columnTypes, schemaDesc, qualityReport, callGeminiInsightsJson, queryHistory]);

  const clearCsvAndGoUpload = useCallback(() => {
    setContext(NO_DATA);
    resetDataSession();
  }, [resetDataSession]);

  const activeQuery = useMemo(() => {
    if (activeQueryIdx === null || !queryHistory.length) return null;
    return queryHistory[activeQueryIdx] || null;
  }, [activeQueryIdx, queryHistory]);

  const refinements = useMemo(
    () => (activeQuery ? getRefinements(activeQuery, columnProfile) : []),
    [activeQuery, columnProfile]
  );

  const value = {
    csvData,
    columns,
    columnTypes,
    schemaDesc,
    fileName,
    exploreChart,
    setExploreChart,

    insights,
    setInsights,
    insightsLoading,
    generateInsights,
    qualityReport,
    columnProfile,
    schema,

    isSample,
    loadSample,
    restoreSampleCustomers,
    tourOpen,
    setTourOpen,
    secondTable,
    addSecondTable,
    clearSecondTable,
    joinSuggestions,

    error,
    setError,
    aiError,

    fileInputRef,
    queryInputRef,
    handleFileUpload,
    handleDrop,

    nlQuery,
    setNlQuery,
    queryHistory,
    setQueryHistory,
    activeQueryIdx,
    setActiveQueryIdx,
    activeQuery,
    queryLoading,
    submitQuery,
    runSql,
    refinements,

    clearCsvAndGoUpload,
    insightsBootKey,
  };

  return (
    <DataDocContext.Provider value={value}>{children}</DataDocContext.Provider>
  );
}
