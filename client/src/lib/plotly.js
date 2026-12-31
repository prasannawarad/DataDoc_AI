import plotlyUrl from "plotly.js-basic-dist-min/plotly-basic.min.js?url";

let loading;

/**
 * Loads the chart library the first time a chart is needed. It is by far the biggest part of the app.
 * A script tag rather than import(): Chrome remembers a failed import() until the page reloads, and a
 * reload would lose the user's file, so "Try again" could never work.
 */
export function loadPlotly() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = plotlyUrl;
    script.onload = () => (window.Plotly ? resolve(window.Plotly) : reject(new Error("Chart library is broken")));
    script.onerror = () => {
      script.remove();
      reject(new Error("Chart library didn't load"));
    };
    document.head.append(script);
  }).catch((err) => {
    loading = undefined; // So the next call tries again.
    throw err;
  });
  return loading;
}
