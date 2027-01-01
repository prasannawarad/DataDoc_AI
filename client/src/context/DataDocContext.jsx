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
import { insightsPayload, sendableIssues } from "../lib/aiPayload.js";
import { cleanInsights, isEmptyReport } from "../lib/insightsAnswer.js";
import { rankIssues, getColumnsUsedInQueries } from "../lib/issueRanking.js";

const DataDocContext = createContext(null);

const NO_DATA = {
  datasetId: 0, // Another number for every file opened, for pages that must start fresh.
  csvData: null, // rows[]
  rowLines: [], // The line of the file each row starts on.
  columns: [],
  columnTypes: {},
  notes: [],
  fileName: "",
  file: null, // The File, to read again. The sample has none.
  delimiter: ",",
  choseDelimiter: false, // The user picked it, so keep offering the choice.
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
  const { columnProfile, isSample, notes, file, delimiter, choseDelimiter, rowLines, datasetId } = context;
  const [openIssueId, setOpenIssueId] = useState(null); // The problem shown on the Problems page.

  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const [error, setError] = useState("");
  const [aiError, setAiError] = useState(""); // Kept apart from `error`: everything but the AI still works.
  const [aiErrorPage, setAiErrorPage] = useState("ask"); // Which page asked: "ask" or "summary".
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

  const setAskAiError = useCallback((message) => {
    setAiError(message);
    setAiErrorPage("ask");
  }, []);

  const {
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
  } = useQueryEngine({
    csvData,
    columns,
    secondTable,
    columnTypes,
    callGeminiJson,
    setError,
    setAiError: setAskAiError,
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
      setOpenIssueId(dataset.qualityReport.issues[0]?.id ?? null);
      setContext((previous) => ({
        datasetId: previous.datasetId + 1,
        csvData: dataset.rows,
        rowLines: dataset.rowLines,
        columns: dataset.columns,
        columnTypes: dataset.columnTypes,
        notes: dataset.notes,
        fileName: dataset.fileName,
        file: dataset.file ?? null,
        delimiter: dataset.delimiter,
        choseDelimiter: Boolean(dataset.choseDelimiter),
        qualityReport: dataset.qualityReport,
        columnProfile: dataset.columnProfile,
        isSample,
      }));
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

  /** What the summary sends to the AI. The Summary page can show it. */
  const summaryRequest = useCallback(() => {
    const rankedIssues = rankIssues(sendableIssues(qualityReport.issues, columns), { columnsUsedInQueries: getColumnsUsedInQueries(queryHistory) });
    const table = { name: "data", rows: csvData, columns, columnTypes };
    return { rankedIssues, payload: insightsPayload(table, { score: qualityReport.score, rankedIssues }) };
  }, [csvData, columns, columnTypes, qualityReport, queryHistory]);

  const generateInsights = useCallback(async () => {
    if (!csvData?.length || insightsRequest.current) return;

    const request = new AbortController();
    insightsRequest.current = request;
    const { signal } = request;

    setInsightsLoading(true);
    setAiError("");
    setAiErrorPage("summary");
    try {
      const { rankedIssues, payload } = summaryRequest();
      const answer = await callGeminiInsightsJson(payload, signal);
      if (signal.aborted) return;
      const report = cleanInsights(answer, rankedIssues);
      if (isEmptyReport(report)) throw new AiError("The AI sent back an empty answer. Try again.");
      setInsights(report);
    } catch (err) {
      if (!signal.aborted) setAiError(err instanceof AiError ? err.message : `The AI's answer didn't work. ${err.message}`);
    } finally {
      // After a new file, the flags belong to that file's request.
      if (insightsRequest.current === request) {
        insightsRequest.current = null;
        setInsightsLoading(false);
      }
    }
  }, [csvData, summaryRequest, callGeminiInsightsJson]);

  const activeQuery = useMemo(() => {
    if (activeQueryIdx === null || !queryHistory.length) return null;
    return queryHistory[activeQueryIdx] || null;
  }, [activeQueryIdx, queryHistory]);

  const refinements = useMemo(
    () => (activeQuery ? getRefinements(activeQuery, columnProfile) : []),
    [activeQuery, columnProfile]
  );

  const value = {
    datasetId,
    csvData,
    rowLines,
    columns,
    columnTypes,
    notes,
    fileName,
    file,
    delimiter,
    choseDelimiter,
    splitFileBy,

    insights,
    setInsights,
    insightsLoading,
    generateInsights,
    summaryRequest,
    qualityReport,
    columnProfile,
    openIssueId,
    setOpenIssueId,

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
    aiErrorPage,
    // An error from SQL belongs beside the SQL, not in the strip on top, when the Ask page is open.
    failedSql: failedSql?.message === error ? failedSql : null,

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
    askedQuestion,
    stopWaiting,
    questionPayload,
    submitQuery,
    runSql,
    refinements,
  };

  return (
    <DataDocContext.Provider value={value}>{children}</DataDocContext.Provider>
  );
}
