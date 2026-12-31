import { useEffect, useRef, useState } from "react";
import { loadPlotly } from "../../lib/plotly.js";
import { isMissing, showValue, toNumber } from "../../lib/values.js";
import { PIE_COLORS, THEME } from "../../styles/theme.js";

const MAX_SLICES = 12;

// All of these are in plotly.js-basic, a build a quarter of the size of the full one.
const TRACES = {
  bar: (x, y) => ({ x, y, type: "bar", marker: { color: THEME.blue } }),
  line: (x, y) => ({ x, y, type: "scatter", mode: "lines+markers", line: { color: THEME.blue, width: 2.5 }, marker: { size: 5, color: THEME.blue } }),
  scatter: (x, y) => ({ x, y, type: "scatter", mode: "markers", marker: { color: THEME.blue, size: 8, opacity: 0.7 } }),
  pie: (x, y) => ({
    labels: x.slice(0, MAX_SLICES),
    values: y.slice(0, MAX_SLICES),
    type: "pie",
    hole: 0.4,
    marker: { colors: PIE_COLORS },
    textfont: { size: 13, color: "#fff" },
  }),
};

/** Plotly turns <b>, <a href> and &amp; in any text into markup, so data must be escaped. */
const plain = (text) => showValue(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildChart({ rows }, chartType, { x_column, y_column, title }) {
  const x = rows.map((r) => (isMissing(r[x_column]) ? "(blank)" : typeof r[x_column] === "string" ? plain(r[x_column]) : r[x_column]));
  const y = rows.map((r) => toNumber(r[y_column]));
  const axis = { gridcolor: THEME.grid, linecolor: THEME.ink2, automargin: true };
  const layout = {
    title: { text: plain(title || ""), font: { family: THEME.font, size: 17, color: THEME.ink } },
    paper_bgcolor: "transparent",
    plot_bgcolor: "transparent",
    font: { family: THEME.font, color: THEME.ink, size: 13 },
    margin: { t: 40, r: 20, b: 30, l: 50 },
    xaxis: { ...axis, tickangle: x.length > 10 ? -45 : "auto" },
    yaxis: axis,
    showlegend: chartType === "pie",
    legend: { font: { size: 13, color: THEME.ink } },
    height: 340,
  };
  return [[TRACES[chartType](x, y)], layout, { responsive: true, displayModeBar: false }];
}

/** Draws nothing if the chart type is "table" or its columns aren't in the data. */
export function ChartRenderer({ data, chartType, config }) {
  const chartRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const { x_column, y_column, title } = config ?? {};
  const canDraw = Object.hasOwn(TRACES, chartType) && data.rows.length > 0 && data.columns.includes(x_column) && data.columns.includes(y_column);

  useEffect(() => {
    if (!canDraw) return;
    const host = chartRef.current;
    let stopped = false;
    let plotly;
    loadPlotly()
      .then((loaded) => {
        if (stopped) return;
        plotly = loaded;
        setStatus("ready");
        return plotly.newPlot(host, ...buildChart(data, chartType, { x_column, y_column, title }));
      })
      .catch(() => !stopped && setStatus("failed"));
    return () => {
      stopped = true;
      plotly?.purge(host);
    };
  }, [canDraw, data, chartType, x_column, y_column, title, attempt]);

  if (!canDraw) return null;
  return (
    <div className="dd-card dd-chart-card">
      {status !== "ready" && (
        <div className="dd-chart-status" role="status">
          {status === "loading" ? (
            "Loading the chart..."
          ) : (
            <>
              The chart couldn&apos;t load. The table has the same numbers.
              <button
                type="button"
                className="dd-link-btn"
                onClick={() => {
                  setStatus("loading");
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </button>
            </>
          )}
        </div>
      )}
      <div ref={chartRef} className="dd-chart-host" role="img" aria-label={`${chartType} chart: ${title || `${y_column} by ${x_column}`}`} />
    </div>
  );
}
