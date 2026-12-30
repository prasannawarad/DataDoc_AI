let loading;

/** Loads the chart library the first time a chart is needed. It is by far the biggest part of the app. */
export function loadPlotly() {
  loading ??= import("plotly.js-basic-dist-min")
    .then((module) => module.default)
    .catch((err) => {
      loading = undefined; // So "Try again" really tries again.
      throw err;
    });
  return loading;
}
