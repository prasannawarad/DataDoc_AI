import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";
import { SchemaCard } from "./SchemaCard.jsx";
import { StatsGrid } from "./StatsGrid.jsx";
import { PreviewChart } from "./PreviewChart.jsx";
import DataQualityHub from "./DataQualityHub.jsx";

export function ExplorePage() {
  const {
    csvData,
    columns,
    columnTypes,
    exploreChart,
    setExploreChart,
    clearCsvAndGoUpload,
    qualityReport,
  } =
    useDataDoc();
  console.log("QUALITY:", qualityReport);
  const navigate = useNavigate();
  const handleRunQuery = (sql) => {
    navigate(ROUTES.QUERY, { state: { prefillSQL: sql } });
  };

  useEffect(() => {
    if (csvData && !exploreChart) {
      const numericCols = columns.filter((c) => columnTypes[c] === "number");
      const textCols = columns.filter((c) => columnTypes[c] === "string");
      if (numericCols.length > 0 && textCols.length > 0) {
        setExploreChart({
          x_column: textCols[0],
          y_column: numericCols[0],
          title: `${numericCols[0]} by ${textCols[0]}`,
        });
      } else if (numericCols.length >= 2) {
        setExploreChart({
          x_column: numericCols[0],
          y_column: numericCols[1],
          title: `${numericCols[1]} vs ${numericCols[0]}`,
        });
      }
    }
  }, [csvData, columns, columnTypes, exploreChart, setExploreChart]);

  if (!csvData) return null;

  return (
    <div className="dd-page-animate">
      <div className="dd-page-header">
        <h2 className="dd-page-title">Data Explorer</h2>
        <p className="dd-page-desc">
          {columns.length} columns · {csvData.length.toLocaleString()} rows
        </p>
        <button
          type="button"
          onClick={() => {
            clearCsvAndGoUpload();
            navigate(ROUTES.UPLOAD);
          }}
          className="dd-link-btn hover-lift"
        >
          ← Upload different file
        </button>
      </div>

      <SchemaCard />
      <StatsGrid />
      <DataQualityHub qualityReport={qualityReport} onRunQuery={handleRunQuery} />
      <PreviewChart />

      <div className="dd-card">
        <h3 className="dd-card-title">
          Data Preview{" "}
          <span className="dd-card-title-inline">(first 100 rows)</span>
        </h3>
        <div className="dd-table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {csvData.slice(0, 100).map((row, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c}>{String(row[c] || "").substring(0, 60)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
