import {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useGemini } from "../hooks/useGemini.js";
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

  const queryInputRef = useRef(null);

  const { callGeminiJson, callGeminiInsightsJson } = useGemini();

  const resetQueryAndCharts = useCallback(() => {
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
  });

  /** Clears everything that belonged to the previous file. */
  const resetDataSession = useCallback(() => {
    resetQuerySession();
    resetQueryAndCharts();
    clearSecondTable();
    setError("");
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

  /** Opens the built-in orders with the customers table beside them. The caller navigates. */
  const loadSample = useCallback(() => {
    openDataset(buildDataset(getSampleOrdersCsv(), SAMPLE_FILE_NAME), { isSample: true });
    replaceSecondTable(
      buildDataset(getSampleCustomersCsv(), SAMPLE_CUSTOMERS_FILE_NAME, tableNameFromFile(SAMPLE_CUSTOMERS_FILE_NAME))
    );
  }, [openDataset, replaceSecondTable]);

  const generateInsights = useCallback(async () => {
    if (!csvData?.length) return;

    const controller = new AbortController();
    const pipelineTimeout = setTimeout(() => controller.abort(), 60_000);

    setInsightsLoading(true);
    try {
      setError("");

      const sampleRows = csvData.slice(0, 20).map((r) => {
        const obj = {};
        columns.forEach((c) => {
          obj[c] = r[c];
        });
        return obj;
      });

      const columnsUsedInQueries = getColumnsUsedInQueries(queryHistory);
      const rankedIssues = rankIssues(qualityReport?.issues || [], { columnsUsedInQueries }).slice(0, 6);

      const prompt = qualityReport
        ? buildDebuggingInsightsPrompt({
            schemaDesc,
            sampleRows,
            qualityReport,
            rankedIssues,
          })
        : buildInsightsPrompt(schemaDesc, sampleRows);

      const baseInsights = await callGeminiInsightsJson(prompt, 0.5, controller.signal);

      await new Promise((r) => setTimeout(r, 1500));

      const perIssue = [];
      for (const issue of rankedIssues.slice(0, 3)) {
        try {
          await new Promise((r) => setTimeout(r, 1000));
          const p = buildIssueInsightPrompt(issue, schema);
          const parsedDetail = await callGeminiInsightsJson(p, 0.4, controller.signal);
          perIssue.push({
            issue,
            explanation: parsedDetail.explanation || "",
            impact: parsedDetail.impact || "",
            recommendation: parsedDetail.recommendation || "",
          });
        } catch {
          perIssue.push({ issue, explanation: "", impact: "", recommendation: "" });
        }
      }

      setInsights({
        ...baseInsights,
        quality: qualityReport || null,
        ranked_issues: rankedIssues,
        issue_insights: perIssue,
      });
    } catch (err) {
      console.error("Insights error:", err);
      setError("Failed to generate insights. Please try again.");
      setInsights({
        text: "Failed to generate insights. Please try again.",
      });
    } finally {
      clearTimeout(pipelineTimeout);
      setInsightsLoading(false);
    }
  }, [csvData, columns, schemaDesc, qualityReport, callGeminiInsightsJson, queryHistory, schema]);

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
    secondTable,
    addSecondTable,
    clearSecondTable,
    joinSuggestions,

    error,
    setError,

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
