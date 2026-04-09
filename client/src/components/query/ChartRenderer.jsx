import { useEffect, useRef } from "react";
import Plotly from "plotly.js-dist-min";
import { PIE_COLORS } from "../../styles/theme.js";

/**
 * Plotly chart — same layout/traces as original PlotlyChart (proper hook component).
 */
export function ChartRenderer({ data, chartType, config }) {
  const chartRef = useRef(null);

  useEffect(() => {
    if (!chartRef.current || !data.rows.length) return;

    const xCol = config?.x_column || data.columns[0];
    const yCol = config?.y_column || data.columns[1] || data.columns[0];
    const xVals = data.rows.map((r) => r[xCol]);
    const yVals = data.rows.map((r) => Number(r[yCol]) || 0);

    const layout = {
      title: {
        text: config?.title || "",
        font: { family: "JetBrains Mono, monospace", size: 14, color: "#CBD5E1" },
      },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: { family: "JetBrains Mono, monospace", color: "#94A3B8", size: 11 },
      margin: { t: 40, r: 20, b: 60, l: 60 },
      xaxis: { gridcolor: "#1E293B", linecolor: "#334155", tickangle: xVals.length > 10 ? -45 : 0 },
      yaxis: { gridcolor: "#1E293B", linecolor: "#334155" },
      showlegend: false,
      height: 340,
    };

    let traces = [];
    switch (chartType) {
      case "bar":
        traces = [{ x: xVals, y: yVals, type: "bar", marker: { color: "#06D6A0", opacity: 0.85, line: { width: 0 } } }];
        break;
      case "line":
        traces = [{
          x: xVals,
          y: yVals,
          type: "scatter",
          mode: "lines+markers",
          line: { color: "#06D6A0", width: 2.5 },
          marker: { size: 5, color: "#06D6A0" },
        }];
        break;
      case "pie":
        traces = [{
          labels: xVals.slice(0, 12),
          values: yVals.slice(0, 12),
          type: "pie",
          hole: 0.4,
          marker: { colors: PIE_COLORS },
          textfont: { size: 11, color: "#E2E8F0" },
        }];
        layout.showlegend = true;
        layout.legend = { font: { size: 10, color: "#94A3B8" } };
        break;
      case "scatter":
        traces = [{
          x: xVals,
          y: yVals,
          type: "scatter",
          mode: "markers",
          marker: { color: "#06D6A0", size: 8, opacity: 0.7 },
        }];
        break;
      default:
        return;
    }

    Plotly.newPlot(chartRef.current, traces, layout, { responsive: true, displayModeBar: false });

    return () => {
      if (chartRef.current) Plotly.purge(chartRef.current);
    };
  }, [data, chartType, config]);

  if (chartType === "table" || !config?.x_column) return null;
  return <div ref={chartRef} className="dd-chart-host" />;
}
