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
import { insightsPayload } from "../lib/aiPayload.js";
import { cleanInsights } from "../lib/insightsAnswer.js";
import { rankIssues, getColumnsUsedInQueries } from "../lib/issueRanking.js";

const DataDocContext = createContext(null);

const NO_DATA = {
  csvData: null, // rows[]
  columns: [],
  columnTypes: {},
  notes: [],
  fileName: "",
  file: null, // The File, to read again. The sample has none.
  delimiter: ",",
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
  const fileName = context.fileName;
  const qualityReport = context.qualityReport;
  const { columnProfile, isSample, notes, file, delimiter } = context;

  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const [error, setError] = useState("");
  const [aiError, setAiError] = useState(""); // Kept apart from `error`: everything but the AI still works.
  const [tourOpen, setTourOpen] = useState(false);

  const queryInputRef = useRef(null);

  const { callGeminiJson, callGeminiInsightsJson } = useGemini();

  const insightsRequest = useRef(null); // The AbortController of the insights request in flight.

  const resetInsights = useCallback(() => {
    insightsRequest.current?.abort();
    insightsRequest.current = null;
    setInsightsLoading(false);
    setInsights(null);
  }, []);

  const { secondTable, readingSecond, addSecondTable, clearSecondTable, replaceSecondTable, joinSuggestions } =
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
    columnTypes,
    callGeminiJson,
    setError,
    setAiError,
  });

  /** Clears everything that belonged to the previous file. */
  const resetDataSession = useCallback(() => {
    resetQuerySession();
    resetInsights();
    clearSecondTable();
    setError("");
    setAiError("");
  }, [resetQuerySession, resetInsights, clearSecondTable]);

  const openDataset = useCallback(
    (dataset, { isSample = false } = {}) => {
      resetDataSession();
      setContext({
        csvData: dataset.rows,
        columns: dataset.columns,
        columnTypes: dataset.columnTypes,
        notes: dataset.notes,
        fileName: dataset.fileName,
        file: dataset.file ?? null,
        delimiter: dataset.delimiter,
        qualityReport: dataset.qualityReport,
        columnProfile: dataset.columnProfile,
        isSample,
      });
    },
    [resetDataSession]
  );

  const { readFile, fileInputRef, handleFileUpload, handleDrop, readingFile, cancelRead } = useCsvParser({
    onDataset: openDataset,
    onError: setError,
  });

  const splitFileBy = useCallback((mark) => readFile(file, { delimiter: mark }), [readFile, file]);

  const restoreSampleCustomers = useCallback(() => {
    replaceSecondTable(
      buildDataset(getSampleCustomersCsv(), SAMPLE_CUSTOMERS_FILE_NAME, tableNameFromFile(SAMPLE_CUSTOMERS_FILE_NAME))
    );
  }, [replaceSecondTable]);

  /** Opens the built-in orders with the customers table beside them. The caller navigates. */
  const loadSample = useCallback(() => {
    cancelRead();
    openDataset(buildDataset(getSampleOrdersCsv(), SAMPLE_FILE_NAME), { isSample: true });
    restoreSampleCustomers();
    setTourOpen(true);
  }, [openDataset, restoreSampleCustomers, cancelRead]);

  const generateInsights = useCallback(async () => {
    if (!csvData?.length || insightsRequest.current) return;

    const request = new AbortController();
    insightsRequest.current = request;
    const { signal } = request;

    setInsightsLoading(true);
    setAiError("");
    try {
      const rankedIssues = rankIssues(qualityReport.issues, { columnsUsedInQueries: getColumnsUsedInQueries(queryHistory) });
      const table = { name: "data", rows: csvData, columns, columnTypes };
      const answer = await callGeminiInsightsJson(insightsPayload(table, { score: qualityReport.score, rankedIssues }), signal);
      if (!signal.aborted) setInsights(cleanInsights(answer, rankedIssues));
    } catch (err) {
      if (!signal.aborted) setAiError(err instanceof AiError ? err.message : `The AI's answer didn't work. ${err.message}`);
    } finally {
      // After a new file, the flags belong to that file's request.
      if (insightsRequest.current === request) {
        insightsRequest.current = null;
        setInsightsLoading(false);
      }
    }
  }, [csvData, columns, columnTypes, qualityReport, callGeminiInsightsJson, queryHistory]);

  const clearCsvAndGoUpload = useCallback(() => {
    cancelRead();
    setContext(NO_DATA);
    resetDataSession();
  }, [resetDataSession, cancelRead]);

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
    notes,
    fileName,
    file,
    delimiter,
    splitFileBy,

    insights,
    setInsights,
    insightsLoading,
    generateInsights,
    qualityReport,
    columnProfile,

    isSample,
    loadSample,
    restoreSampleCustomers,
    tourOpen,
    setTourOpen,
    secondTable,
    readingSecond,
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
    readingFile,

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
  };

  return (
    <DataDocContext.Provider value={value}>{children}</DataDocContext.Provider>
  );
}
