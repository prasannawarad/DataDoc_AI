import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ChartRenderer } from "../query/ChartRenderer.jsx";

export function PreviewChart() {
  const { csvData, columns, exploreChart, setExploreChart } = useDataDoc();

  if (!exploreChart) return null;

  return (
    <div className="dd-card">
      <h3 className="dd-card-title">Preview</h3>
      <div className="dd-preview-controls">
        <select
          className="dd-select"
          value={exploreChart.x_column}
          onChange={(e) =>
            setExploreChart((prev) => ({
              ...prev,
              x_column: e.target.value,
              title: `${prev.y_column} by ${e.target.value}`,
            }))
          }
        >
          {columns.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <span className="dd-preview-vs">vs</span>
        <select
          className="dd-select"
          value={exploreChart.y_column}
          onChange={(e) =>
            setExploreChart((prev) => ({
              ...prev,
              y_column: e.target.value,
              title: `${e.target.value} by ${prev.x_column}`,
            }))
          }
        >
          {columns.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <ChartRenderer
        data={{ rows: csvData.slice(0, 50), columns }}
        chartType="bar"
        config={exploreChart}
      />
    </div>
  );
}
