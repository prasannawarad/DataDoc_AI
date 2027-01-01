import { useEffect, useRef, useState } from "react";
import { buildChart, chartKind, FIRST_BARS, readable } from "../../lib/chart.js";
import { loadPlotly } from "../../lib/plotly.js";

/**
 * A chart with its title in words. The caller checks that the columns are there (chartPlace() in answerView.js), and
 * shows the same numbers as a table or as text, for people who can't see the chart.
 */
export function Chart({ data, type, config }) {
  const hostRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const { x_column, y_column, title } = config;
  const kind = chartKind(data, type, config);
  const hasMore = kind === "bar" && data.rows.length > FIRST_BARS;

  useEffect(() => {
    const host = hostRef.current;
    let stopped = false;
    let plotly;
    loadPlotly()
      .then((loaded) => {
        if (stopped) return;
        plotly = loaded;
        setStatus("ready");
        return plotly.newPlot(host, ...buildChart(data, type, { x_column, y_column }, { width: host.offsetWidth || undefined, maxBars: showAll ? Infinity : FIRST_BARS }));
      })
      .catch(() => !stopped && setStatus("failed"));
    return () => {
      stopped = true;
      plotly?.purge(host);
    };
  }, [data, type, x_column, y_column, attempt, showAll]);

  const words = readable(title || `${y_column} by ${x_column}`);
  return (
    <figure className="chart">
      <figcaption>{words}</figcaption>
      {status !== "ready" && (
        <p className="chart-status" role="status">
          {status === "loading" ? (
            "Drawing the chart…"
          ) : (
            <>
              The chart couldn&apos;t load. The numbers are all here without it.{" "}
              <button
                type="button"
                className="link"
                onClick={() => {
                  setStatus("loading");
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </button>
            </>
          )}
        </p>
      )}
      <div ref={hostRef} className="chart-host" role="img" aria-label={`${kind} chart: ${words}`} />
      {hasMore && (
        <p className="chart-more">
          {showAll ? `All ${data.rows.length}` : `The first ${FIRST_BARS} of ${data.rows.length}`}{" "}
          <button type="button" className="link" onClick={() => setShowAll(!showAll)}>
            {showAll ? "Show fewer" : "Show all"}
          </button>
        </p>
      )}
    </figure>
  );
}
