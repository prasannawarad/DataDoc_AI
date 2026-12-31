// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppShell } from "./App.jsx";
import { DataDocProvider } from "./context/DataDocContext.jsx";
import { loadPlotly } from "./lib/plotly.js";

vi.mock("./lib/plotly.js", () => ({ loadPlotly: vi.fn() }));

const click = (name, scope = screen) => fireEvent.click(scope.getByRole("button", { name }));
const goTo = (page) => fireEvent.click(screen.getByRole("link", { name: page }));
const csv = (name, text) => Object.assign(new File([text], name), { arrayBuffer: async () => new TextEncoder().encode(text).buffer });
const upload = (file) => fireEvent.change(screen.getByLabelText("CSV file"), { target: { files: [file] } });
const box = () => screen.getByLabelText("Question or SQL");
const ask = (text) => {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.keyDown(box(), { key: "Enter" });
};
const answer = (value) => Response.json({ text: JSON.stringify(value) });
/** What a static host sends when there is no API: the app's own page, with status 200. */
const htmlPage = () => new Response("<!DOCTYPE html>");

let newPlot;
beforeEach(() => {
  newPlot = vi.fn();
  loadPlotly.mockReset().mockResolvedValue({ newPlot, purge: vi.fn() });
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("fetch", vi.fn(async () => htmlPage()));
  render(
    <MemoryRouter>
      <DataDocProvider>
        <AppShell />
      </DataDocProvider>
    </MemoryRouter>
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("sample data, all five tour steps, then a chip, without the AI", async () => {
  click("Try it with sample data");
  for (let step = 1; step <= 5; step++) {
    expect(screen.getByText(`${step - 1} of 5 done · no AI needed`)).toBeTruthy();
    click("Run this step");
  }
  expect(screen.getByText(/That's the tour/)).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Which customer segments spend the most?" })).toBeTruthy();
  await waitFor(() => expect(newPlot).toHaveBeenCalled());

  // A finished step opens its earlier result instead of running again.
  click(/Step 1, done/);
  expect(screen.getByRole("heading", { name: "Which orders look far too big?" })).toBeTruthy();

  click("Lowest first", within(screen.getByRole("group", { name: "Refine this result" })));
  expect(screen.getByRole("heading", { name: "Lowest first" })).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});

it("hides and reopens the tour", () => {
  click("Try it with sample data");
  click("Hide");
  expect(screen.queryByRole("region", { name: "Guided tour" })).toBeNull();
  click("Show the guided tour");
  expect(screen.getByRole("region", { name: "Guided tour" })).toBeTruthy();
});

it("offers the customers table back when the tour needs it", () => {
  click("Try it with sample data");
  goTo("Explore");
  click("Remove");
  goTo("Query");
  click(/^Step 5/);
  expect(screen.getByText(/isn't loaded/)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  click("Load customers");
  click("Run this step");
  expect(screen.getByRole("heading", { name: "Which customer segments spend the most?" })).toBeTruthy();
});

it("'Show rows' and 'Show fix' run at once and open the result", () => {
  click("Try it with sample data");
  goTo("Explore");
  const issue = () => screen.getByText('5.9% missing in "channel"').closest("li");
  click("Show rows", within(issue()));
  expect(screen.getByRole("heading", { name: /^Problem: 5.9% missing/ })).toBeTruthy();
  expect(screen.getByText("(12 rows)")).toBeTruthy();
  expect(screen.getAllByText("null").length).toBeGreaterThanOrEqual(12);

  goTo("Explore");
  click("Show fix", within(issue()));
  expect(screen.getByText(/The file itself isn't changed/)).toBeTruthy();
  expect(screen.getByText("(first 100 of 192 rows)")).toBeTruthy();
});

it("runs a suggested join", () => {
  click("Try it with sample data");
  goTo("Explore");
  expect(screen.getByText(/98.5% of your rows find a match/)).toBeTruthy();
  click("Run join");
  expect(screen.getByRole("heading", { name: "Join customers on customer_id" })).toBeTruthy();
  expect(screen.getByText("(first 100 of 201 rows)")).toBeTruthy();
});

it("warns when a join repeats rows", async () => {
  upload(csv("orders.csv", "order_id,team_id\n1,a\n2,b\n3,a\n"));
  await screen.findByRole("heading", { name: "Explore" });
  fireEvent.change(screen.getByLabelText("Second CSV file"), {
    target: { files: [csv("teams.csv", "team_id,member\na,Ann\na,Bob\nb,Cy\n")] },
  });
  expect(await screen.findByText(/Totals may be too high/)).toBeTruthy();
});

it("when the AI is missing, says so and keeps SQL working", async () => {
  click("Try it with sample data");
  ask("How many orders are there?");
  expect((await screen.findByRole("alert")).textContent).toMatch(/AI isn't set up on this site.*SQL still works.*guided tour/);
  expect(box().value).toBe("How many orders are there?");

  ask("SELECT COUNT(*) AS n FROM data");
  expect(screen.getByText("(1 row)")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("Insights keeps the quality results when the AI fails, and can try again", async () => {
  click("Try it with sample data");
  goTo("Insights");
  expect(screen.getByText("59/100")).toBeTruthy();
  expect(screen.getByText(/^This sends Google Gemini .* first 5 rows/)).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled(); // Nothing leaves the browser until the button is pressed.
  click("Write AI summary");
  expect((await screen.findByRole("alert")).textContent).toMatch(/AI isn't set up/);
  expect(screen.getByText("59/100")).toBeTruthy();
  expect(screen.getByText("4 duplicate rows (2%)")).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(1);
  click("Write AI summary");
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  await screen.findByRole("alert");
});

it("Insights for a new file never shows the previous file's answer", async () => {
  const replies = [];
  fetch.mockImplementation(() => new Promise((resolve) => replies.push((summary) => resolve(answer({ summary })))));
  upload(csv("old.csv", "id,v\n1,2\n2,3\n"));
  await screen.findByRole("heading", { name: "Explore" });
  goTo("Insights");
  click("Write AI summary");
  await waitFor(() => expect(replies).toHaveLength(1));

  fireEvent.click(screen.getByRole("link", { name: /DataDoc/ }));
  upload(csv("new.csv", "id,w\n1,2\n2,3\n"));
  await screen.findByRole("heading", { name: "Explore" });
  goTo("Insights");
  click("Write AI summary");
  await waitFor(() => expect(replies).toHaveLength(2));

  replies[0]("About the old file");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.queryByText("About the old file")).toBeNull();
  replies[1]("About the new file");
  expect(await screen.findByText("About the new file")).toBeTruthy();
  expect(screen.queryByText("About the old file")).toBeNull();
});

it("says what is wrong with a file it can't open", async () => {
  const dropZone = screen.getByRole("button", { name: /Drop a CSV here/ });
  fireEvent.drop(dropZone, { dataTransfer: { files: [csv("report.xlsx", "x")] } });
  expect((await screen.findByRole("alert")).textContent).toMatch(/"report.xlsx" isn't a CSV file/);
  upload(csv("empty.csv", "only,headers"));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/at least a header and one data row/));
});

it("moves to the question box with / and Ctrl+K", () => {
  click("Try it with sample data");
  fireEvent.keyDown(document.body, { key: "/" });
  expect(document.activeElement).toBe(box());
  box().blur();
  fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
  expect(document.activeElement).toBe(box());
});

it("keeps the table and offers a retry when the chart library fails to load", async () => {
  loadPlotly.mockRejectedValueOnce(new Error("offline"));
  click("Try it with sample data");
  click("Rows per region");
  expect(await screen.findByText(/The chart couldn't load/)).toBeTruthy();
  expect(screen.getByRole("region", { name: "Query results" })).toBeTruthy();
  click("Try again");
  await waitFor(() => expect(newPlot).toHaveBeenCalledTimes(1));
  expect(screen.queryByText(/The chart couldn't load/)).toBeNull();
});

it("an AI answer of the wrong shape can't break the page", async () => {
  fetch.mockImplementation(async () => answer({ sql: "SELECT * FROM data", explanation: { a: 1 }, chart_type: ["x"], chart_config: { x_column: {}, title: {} } }));
  click("Try it with sample data");
  ask("Show everything");
  expect(await screen.findByRole("heading", { name: "Show everything" })).toBeTruthy();
  expect(screen.getByText("(first 100 of 204 rows)")).toBeTruthy();
});

it("a page that crashes keeps the loaded file", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  loadPlotly.mockImplementation(() => { throw new Error("crash"); });
  click("Try it with sample data");
  click("Rows per region");
  expect(screen.getByRole("alert").textContent).toMatch(/file and query history are still here/);
  loadPlotly.mockResolvedValue({ newPlot, purge: vi.fn() });
  click("Try again");
  expect(screen.getByRole("heading", { name: "Rows per region" })).toBeTruthy();
});

it("shows that a file is being read", async () => {
  upload(Object.assign(new File(["x"], "big.csv"), { arrayBuffer: () => new Promise(() => {}) }));
  expect(await screen.findByText(/Reading big.csv/)).toBeTruthy();
});

it("lists rows that don't fit the header, without offering a fix", async () => {
  upload(csv("bad.csv", "name;city\nSmith; John;Dallas\nAna;Austin\nBo;Waco\n"));
  const issue = (await screen.findByText(/1 row has more cells than the header \(line 2\)/)).closest("li");
  expect(screen.getByText(/separated by semicolons/)).toBeTruthy();
  expect(within(issue).queryByRole("button", { name: "Show fix" })).toBeNull();
  click("Show rows", within(issue));
  expect(screen.getByText("(1 row)")).toBeTruthy();
  expect(screen.getByText("Dallas")).toBeTruthy();
});

it("a wrong delimiter can be changed on Explore, which reads the same file again", async () => {
  upload(csv("prices.csv", "name;price, EUR\nlamp;1,5\nmug;2,5\npen;0,9"));
  const splitBy = await screen.findByLabelText("Split by");
  expect(splitBy.value).toBe(";");
  expect(screen.getByText(/commas would fit too/)).toBeTruthy();
  fireEvent.change(splitBy, { target: { value: "," } });
  expect(await screen.findByRole("columnheader", { name: "name;price" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Split by"), { target: { value: ";" } });
  expect(await screen.findByRole("columnheader", { name: "price, EUR" })).toBeTruthy();
});

it("a year keeps its look behind an alias", async () => {
  upload(csv("y.csv", "year,n\n2023,1\n2024,2"));
  await screen.findByRole("heading", { name: "Explore" });
  goTo("Query");
  ask("SELECT MAX(year) AS y FROM data");
  expect(await screen.findByRole("cell", { name: "2024" })).toBeTruthy();
});
