/** Turns a query result into Plotly input, in the app's own look. Pure functions. */
import { formatShort, isMissing, isYearName, showValue, sourceOf, toDate, toNumber } from "./values.js";
import { PIE_COLORS, THEME } from "../styles/theme.js";

export const CHART_TYPES = ["bar", "line", "scatter", "pie"];
export const FIRST_BARS = 12;
const MAX_SLICES = 6; // More can't be told apart, so those become bars.
const MAX_TICKS = 8;
const BAR = 34;
const MAX_HOVER = 120;

/** Plotly turns <b>, <a href> and &amp; in any text into markup, so data must be escaped. */
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Cuts the middle out, because long names often differ only at their end. */
const cut = (text, max) => (text.length > max ? `${text.slice(0, Math.ceil(max * 0.6)).trimEnd()}…${text.slice(-Math.floor(max * 0.4)).trimStart()}` : text);
const nameOf = (value) => (isMissing(value) ? "(blank)" : showValue(value));

/** "avg_order by clean_region" -> "Avg order by clean region" */
export function readable(text) {
  const words = text.replace(/_+/g, " ").trim();
  if (words.length < 3) return words; // "n", "q1"
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The kind of chart that can show this result honestly: a pie only with a few parts that add up to a whole. */
export function chartKind({ rows }, type, { y_column }) {
  if (type !== "pie") return type;
  const values = rows.map((r) => toNumber(r[y_column]));
  return rows.length <= MAX_SLICES && values.every((v) => v !== null && v >= 0) ? "pie" : "bar";
}

/**
 * @param result   { rows, columns, sourceColumns }
 * @param type     one of CHART_TYPES
 * @param config   { x_column, y_column }
 * @param options  width: of the box, for the length of names. maxBars: how many bars to draw
 * @returns {[traces, layout, settings]} for Plotly.newPlot
 */
export function buildChart(result, type, { x_column, y_column }, { width = 700, maxBars = FIRST_BARS } = {}) {
  const isNarrow = width < 480;
  const source = (column) => sourceOf(result.sourceColumns ?? {}, column);
  const kind = chartKind(result, type, { y_column });
  const rows = kind === "bar" ? result.rows.slice(0, maxBars) : result.rows;
  const names = rows.map((r) => nameOf(r[x_column]));
  const y = rows.map((r) => toNumber(r[y_column]));
  const values = y.map((v) => (v === null ? "no value" : formatShort(v, source(y_column))));
  const hover = names.map((name, i) => `${escape(cut(name, MAX_HOVER))}<br><b>${values[i]}</b>`);
  const settings = { responsive: true, displayModeBar: false };

  const layout = {
    paper_bgcolor: "transparent",
    plot_bgcolor: "transparent",
    font: { family: THEME.font, color: THEME.ink, size: isNarrow ? 14 : 15 },
    hoverlabel: { bgcolor: THEME.ink, bordercolor: THEME.ink, font: { family: THEME.font, color: "#fff", size: 15 }, align: "left" },
    showlegend: false,
    dragmode: false, // Or a finger on the chart would zoom instead of scroll.
    margin: { t: 8, r: 12, b: 8, l: 8 },
    height: isNarrow ? 260 : 320,
  };
  const common = { hoverinfo: "text", hovertext: hover };

  if (kind === "pie") {
    const labels = names.map((name) => escape(cut(name, isNarrow ? 14 : 24)));
    return [
      [{ ...common, type: "pie", labels: labels.map((l, i) => `${l}${"\u200b".repeat(i)}`), values: y, hole: 0.5, sort: false, direction: "clockwise", textinfo: "label+percent", textposition: "outside", automargin: true, marker: { colors: PIE_COLORS, line: { color: "#fff", width: 2 } } }],
      { ...layout, margin: { t: 30, r: 30, b: 30, l: 30 } },
      settings,
    ];
  }

  if (kind === "bar") {
    // Sideways, so names stay readable, each with its value. Placed by number: two rows can have the same name.
    const positions = rows.map((_, i) => i);
    const isLow = y.some((v) => v < 0);
    return [
      [{ ...common, type: "bar", orientation: "h", x: y, y: positions, text: values, textposition: "outside", cliponaxis: false, textfont: { size: isNarrow ? 14 : 15, color: THEME.ink }, marker: { color: THEME.blue } }],
      {
        ...layout,
        bargap: 0.24,
        height: Math.max(3, rows.length) * BAR + 16,
        margin: { ...layout.margin, l: isLow ? 60 : 8, r: isNarrow ? 70 : 90 },
        xaxis: { visible: false, fixedrange: true, rangemode: "tozero" },
        yaxis: { tickvals: positions, ticktext: names.map((name) => `${escape(cut(name, isNarrow ? 16 : 28))}  `), range: [rows.length - 0.5, -0.5], fixedrange: true, showgrid: false, zeroline: false, automargin: true },
      },
      settings,
    ];
  }

  const filled = result.rows.filter((r) => !isMissing(r[x_column]));
  const axis = { gridcolor: THEME.grid, gridwidth: 1, zerolinecolor: THEME.grid, linecolor: THEME.ink2, tickfont: { color: THEME.ink2 }, fixedrange: true, automargin: true };
  const title = (column) => ({ text: escape(cut(readable(column), 40)), font: { size: 14, color: THEME.ink2 }, standoff: 10 });
  let x;
  let xaxis;
  if (filled.length && filled.every((r) => toDate(r[x_column]) !== null)) {
    x = rows.map((r) => (isMissing(r[x_column]) ? null : new Date(toDate(r[x_column])).toISOString()));
    xaxis = { type: "date", nticks: isNarrow ? 4 : MAX_TICKS };
  } else if (filled.length && filled.every((r) => toNumber(r[x_column]) !== null)) {
    x = rows.map((r) => toNumber(r[x_column]));
    xaxis = { type: "linear", nticks: isNarrow ? 5 : MAX_TICKS, ...(isYearName(source(x_column)) && { tickformat: "d" }) };
  } else {
    x = rows.map((_, i) => i);
    const step = Math.ceil(rows.length / (isNarrow ? 4 : MAX_TICKS));
    const shown = x.filter((i) => i % step === 0);
    xaxis = { tickvals: shown, ticktext: shown.map((i) => escape(cut(names[i], isNarrow ? 10 : 16))), tickangle: 0 };
  }
  const isLine = kind === "line";
  // From zero, so a small change doesn't look like a big one, unless that would flatten the line.
  const numbers = y.filter((v) => v !== null);
  const low = Math.min(...numbers);
  const startsAtZero = low >= 0 && low < Math.max(...numbers) * 0.6;
  return [
    [{
      ...common, type: "scatter", x, y, mode: isLine ? "lines+markers" : "markers", cliponaxis: false,
      line: { color: THEME.blue, width: 3 },
      marker: { color: THEME.blue, size: isLine ? 7 : 9, opacity: isLine ? 1 : 0.6 },
    }],
    { ...layout, xaxis: { ...axis, ...xaxis, showgrid: !isLine, title: isLine ? undefined : title(x_column) }, yaxis: { ...axis, nticks: 5, separatethousands: true, rangemode: startsAtZero ? "tozero" : "normal", title: isLine ? undefined : title(y_column) } },
    settings,
  ];
}
