// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppShell } from "./App.jsx";
import { DataDocProvider } from "./context/DataDocContext.jsx";
import { loadPlotly } from "./lib/plotly.js";
import { TOUR_QUESTIONS } from "./lib/sampleData.js";

vi.mock("./lib/plotly.js", () => ({ loadPlotly: vi.fn() }));

const click = (name, scope = screen) => fireEvent.click(scope.getByRole("button", { name }));
/** The home page has this button at both ends. */
const openSample = () => fireEvent.click(screen.getAllByRole("button", { name: "Try the sample file" })[0]);
const goTo = (page) => fireEvent.click(within(screen.getByRole("navigation", { name: "Pages" })).getByRole("link", { name: new RegExp(`^${page}`) }));
const problem = (name) => screen.findByRole("heading", { level: 1, name });
/** Opens the sample, which starts on Problems, and goes to Ask. */
const askSample = () => {
  openSample();
  goTo("Ask");
};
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

const QUESTIONS = TOUR_QUESTIONS.map((step) => step.question);
const answerTitle = () => screen.getByRole("heading", { level: 2, name: (_, el) => el.id === "answer-title" }).textContent;
const strip = () => within(screen.getByRole("region", { name: "Questions to try" }));

it("home: a marked row says why, shows the cleaned result and takes it back", async () => {
  const sheet = () => within(screen.getByRole("region", { name: "The sample file, marked up" }));
  expect(screen.getByText("59/100")).toBeTruthy();
  const note = () => sheet().getByRole("button", { name: /^same as row 11/ });
  fireEvent.click(note());
  expect(note().getAttribute("aria-expanded")).toBe("true");
  const slip = sheet().getByRole("dialog", { name: "4 rows repeat another row" });
  expect(document.activeElement).toBe(slip);
  expect(within(slip).getByText("SELECT DISTINCT * FROM data")).toBeTruthy();
  fireEvent.keyDown(slip, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(note());

  fireEvent.click(note());
  click("Show the sheet without the repeats");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(sheet().getByRole("status").textContent).toBe("Repeats removed: 200 rows left. The file isn't changed.");
  await waitFor(() => expect(document.activeElement.textContent).toBe("Undo"));
  click("Undo");
  expect(sheet().getByRole("status").textContent).toMatch(/^Click a red mark/);
  // Row 150 isn't the first row with its problem. Undo goes back to it, not to the first.
  fireEvent.click(sheet().getByRole("button", { name: /Row 150/ }));
  click("Show the sheet without them");
  click("Undo");
  expect(document.activeElement.textContent).toMatch(/Row 150/);
});

it("home: a mark opens its problem in the app", async () => {
  click(/^same place as West\?/);
  click("Join 6 spellings into 4 regions");
  expect(within(screen.getByRole("dialog")).getByText("89")).toBeTruthy(); // 86 West and 3 west.
  click("Open this in the app");
  expect(await problem("Same region, different spelling")).toBeTruthy();
});

it("home: the regions as written and cleaned, and questions that run without the AI", () => {
  expect(screen.getByText("North: 540.27, 47 orders")).toBeTruthy();
  click("Cleaned");
  expect(screen.getByText("North: 228.1, 46 orders")).toBeTruthy();
  expect(screen.getByText(/East leads. North drops from 540 to 228/)).toBeTruthy();

  const answer = within(screen.getByRole("region", { name: "Answer" }));
  expect(answer.getByRole("heading", { name: "How does revenue change month by month?" })).toBeTruthy();
  expect(answer.getAllByRole("listitem")).toHaveLength(12);
  click("Which orders look far too big?");
  expect(answer.getAllByText(/far from the rest/)).toHaveLength(4);
  click("Which customer segments spend the most?");
  expect(answer.getAllByRole("listitem")).toHaveLength(3);
  expect(fetch).not.toHaveBeenCalled();
  click("Ask your own question");
  expect(box()).toBeTruthy();
});

it("sample data, all five questions, then a chip, without the AI", async () => {
  askSample();
  QUESTIONS.forEach((question, i) => {
    expect(screen.getByText(`${i} of 5 done`)).toBeTruthy();
    click(question, strip());
    expect(answerTitle()).toBe(question);
  });
  expect(screen.getByText("5 of 5 done")).toBeTruthy();
  await waitFor(() => expect(newPlot).toHaveBeenCalled());

  // A finished question opens its earlier answer instead of running again.
  click(/^Which orders look far too big\? ?, done$/);
  expect(answerTitle()).toBe(QUESTIONS[0]);
  const history = () => within(screen.getByRole("complementary", { name: "Asked so far" })).getAllByRole("listitem");
  expect(history()).toHaveLength(5);

  click("Lowest first", within(screen.getByRole("group", { name: "Now try" })));
  expect(answerTitle()).toBe("Lowest first");
  expect(screen.getByText(new RegExp(`A follow-up to “${QUESTIONS[0].replace("?", "\\?")}”`))).toBeTruthy();
  expect(history()).toHaveLength(6);
  expect(fetch).not.toHaveBeenCalled();
});

it("hides and reopens the questions", () => {
  askSample();
  click("Hide");
  expect(screen.queryByRole("region", { name: "Questions to try" })).toBeNull();
  click("Show the five questions");
  expect(strip()).toBeTruthy();
});

it("offers the customers table back when a question needs it, then goes on", async () => {
  openSample();
  goTo("Data");
  click("Remove");
  goTo("Ask");
  click(QUESTIONS[4], strip());
  expect(screen.getByText(/isn't loaded/)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  click("Load customers and run it");
  await waitFor(() => expect(answerTitle()).toBe(QUESTIONS[4]));
});

it("the line under the box says where the text will go", async () => {
  askSample();
  const line = () => document.getElementById("where-it-goes").textContent;
  const type = (text) => fireEvent.change(box(), { target: { value: text } });
  expect(line()).toMatch(/two tables: data \(the orders\) and customers. SQL runs in your browser/);
  type("SELECT * FROM data");
  expect(line()).toMatch(/This is SQL.*Nothing is sent/);
  expect(screen.getByRole("button", { name: "Run" })).toBeTruthy();
  type("SELECT * FROM dta");
  expect(line()).toMatch(/Almost SQL.*goes to Google Gemini as a question/);
  type("Which region sells most?");
  expect(line()).toMatch(/sends Google Gemini your question, the number of rows and columns, and for the first 60 columns.*up to 3 examples, for both tables. The second one is called customers/);
  const details = screen.getByText("See exactly what is sent").closest("details");
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(JSON.parse(screen.getByLabelText("What is sent to the AI").textContent).question).toBe("Which region sells most?");
  expect(fetch).not.toHaveBeenCalled();
  click("Ask Gemini");
  await screen.findByRole("alert");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("Enter runs the box and Shift+Enter doesn't", () => {
  askSample();
  fireEvent.change(box(), { target: { value: "SELECT COUNT(*) AS n FROM data" } });
  fireEvent.keyDown(box(), { key: "Enter", shiftKey: true });
  expect(screen.getByText("Nothing asked yet")).toBeTruthy();
  fireEvent.keyDown(box(), { key: "Enter" });
  expect(answerTitle()).toBe("What your SQL found");
  expect(screen.getByText("204").tagName).toBe("DD"); // One number is shown big, not as a table.
  expect(screen.queryByRole("table")).toBeNull();
});

it("wrong SQL stays in the box, with a way to fix it", () => {
  askSample();
  ask("SELECT regoin FROM data");
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toMatch(/This SQL didn't run. Unknown column "regoin".*Did you mean region/);
  expect(box().value).toBe("SELECT regoin FROM data");
  goTo("Data");
  expect(screen.queryByRole("alert")).toBeNull(); // It stays with the box it came from.
  goTo("Ask");
  fireEvent.keyDown(box(), { key: "Enter" });
  click("Change it to region");
  expect(box().value).toBe("SELECT region FROM data");
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.keyDown(box(), { key: "Enter" });
  expect(screen.getByText("First 12 of 204 rows")).toBeTruthy();
});

it("a query that finds nothing leads to the values that are there", () => {
  askSample();
  ask("SELECT * FROM data WHERE region = 'Wst'");
  expect(screen.getByText("No rows")).toBeTruthy();
  click("See every region in the file");
  expect(answerTitle()).toBe("What is in region?");
  expect(screen.getByText("(blank)")).toBeTruthy();
});

it("SQL runs while the AI works on a question", async () => {
  fetch.mockImplementation(() => new Promise(() => {}));
  askSample();
  ask("How many orders?");
  await screen.findByText(/Gemini is writing/);
  ask("SELECT COUNT(*) AS n FROM data");
  expect(screen.getByText("204")).toBeTruthy();
  expect(screen.getByText(/Gemini is writing/)).toBeTruthy();
});

it("a suggested question takes the place of the one the AI was working on", async () => {
  const asked = [];
  fetch.mockImplementation(async (url, { body, signal }) => {
    if (url.endsWith("/insights")) return answer({ summary: "S", suggested_queries: ["How many orders?"] });
    asked.push({ question: JSON.parse(body).question, signal });
    return asked.length === 1 ? new Promise(() => {}) : answer({ sql: "SELECT COUNT(*) AS n FROM data" });
  });
  askSample();
  ask("Something slow");
  goTo("Summary");
  click("Write AI summary");
  fireEvent.click(await screen.findByRole("button", { name: "How many orders?" }));
  expect(await screen.findByRole("heading", { name: "How many orders?" })).toBeTruthy();
  expect(asked.map((a) => a.question)).toEqual(["Something slow", "How many orders?"]);
  expect(asked[0].signal.aborted).toBe(true);
  expect(box().value).toBe("Something slow"); // Not answered, so it isn't lost.
});

it("shows Gemini's SQL when it doesn't run, to correct it", async () => {
  fetch.mockImplementation(async () => answer({ sql: "SELECT regoin FROM data" }));
  askSample();
  ask("Which regions?");
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toMatch(/Gemini's SQL didn't run.*Unknown column "regoin"/);
  expect(within(alert).getByLabelText("The SQL Gemini wrote").textContent).toBe("SELECT regoin FROM data");
  click("Change it to region");
  expect(box().value).toBe("SELECT region FROM data");
});

it("a result column can have any name", () => {
  askSample();
  ask("SELECT COUNT(*) AS constructor, region AS toString FROM data GROUP BY region");
  expect(answerTitle()).toBe("What your SQL found");
  ask("SELECT COUNT(*) AS constructor FROM data");
  expect(screen.getByText("204").tagName).toBe("DD");
});

it("the keyboard goes to the new page's title when the button that led there is gone", async () => {
  openSample();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })));
  goTo("Data");
  click(/^west ?, spelled differently from most/, within(screen.getByRole("region", { name: "Rows from your file" })));
  expect(document.activeElement.textContent).toBe("Same region, different spelling");
});

it("opens one of two dropped files, and says so", async () => {
  fireEvent.drop(document.body, { dataTransfer: { types: ["Files"], files: [csv("a.csv", "a\n1\n"), csv("b.csv", "b\n1\n")] } });
  expect(await screen.findByText(/Only a.csv was opened, not b.csv/)).toBeTruthy();
});

it("averages start on two different columns", async () => {
  upload(csv("n.csv", "a,b\n1.5,2.5\n3.5,4.5\n"));
  await problem("Nothing to mark");
  goTo("Data");
  const [y, x] = ["Average", "by"].map((name) => screen.getByLabelText(new RegExp(`^${name}`)).value);
  expect([y, x]).toEqual(["a", "b"]);
});

it("the repeats are counted without the rows they copy", () => {
  openSample();
  click(/^4 rows repeat another row/);
  expect(screen.getByRole("button", { name: "The repeats (4)" })).toBeTruthy();
  expect(screen.getByText("Each repeat is shown under the row it copies.")).toBeTruthy();
});

it("an earlier answer isn't read as the reply to a later question", async () => {
  askSample();
  ask("SELECT COUNT(*) AS n FROM data");
  expect(screen.queryByText("Your last answer")).toBeNull();
  ask("SELECT nope FROM data");
  expect(screen.getByText("Your last answer")).toBeTruthy();
  ask("SELECT COUNT(*) AS m FROM data");
  expect(screen.queryByText("Your last answer")).toBeNull();
});

it("an answer that arrives after other SQL failed is not the last one", async () => {
  let reply;
  fetch.mockImplementation(() => new Promise((resolve) => (reply = resolve)));
  askSample();
  ask("How many orders?");
  ask("SELECT nope FROM data");
  reply(answer({ sql: "SELECT COUNT(*) AS n FROM data" }));
  expect(await screen.findByRole("heading", { name: "How many orders?" })).toBeTruthy();
  expect(screen.queryByText("Your last answer")).toBeNull();
});

it("a good-to-know note pressed on another page is the one in focus", async () => {
  const names = Array.from({ length: 30 }, (_, i) => `Ann Lee ${i},${i % 3}`);
  upload(csv("people.csv", ["name,team", ...names].join("\n")));
  await problem("Nothing to mark");
  const note = "Nearly every value in name is different";
  expect(document.activeElement.textContent).not.toBe(note);
  goTo("Data");
  click(note);
  expect(await screen.findByRole("heading", { level: 3, name: note })).toBe(document.activeElement);
});

it("blanks in rows that end early are told apart, with the same counts everywhere", async () => {
  upload(csv("short.csv", "a,b,c\n1,2,x\n2\n3,4,\n4,5,y\n"));
  await problem("1 blank cell in c");
  expect(screen.getByText(/^1 blank cell, plus 1 in a row that ends early\./)).toBeTruthy();
  expect(screen.getByRole("button", { name: "The rows (2)" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Without them (2)" })).toBeTruthy();
  goTo("Data");
  const facts = (name) => screen.getByRole("heading", { level: 3, name }).closest("li").querySelector(".data-facts").textContent;
  expect(facts("a")).toMatch(/no blanks$/);
  expect(facts("b")).toMatch(/1 blank \(25%\), in a row that ends early$/);
  expect(facts("c")).toMatch(/2 blank \(50%\), 1 of them in a row that ends early$/);
});

it("the keyboard keeps its place when the pressed button goes away", async () => {
  fetch.mockImplementation(() => new Promise(() => {}));
  const header = Array.from({ length: 25 }, (_, i) => `c${i + 1}`);
  upload(csv("wide.csv", [header.join(","), header.map((_, i) => i).join(","), header.map((_, i) => i + 1).join(",")].join("\n")));
  await screen.findByRole("heading", { level: 1 });
  goTo("Data");
  click("Show all 25 columns");
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3, name: "c21" }).closest("li"));
  goTo("Ask");
  ask("Anything odd?");
  click("Stop waiting");
  expect(document.activeElement).toBe(box());
  goTo("Summary");
  click("Write AI summary");
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Want it in words?" }));
});

it("a column of different names is good to know, and no problem", async () => {
  const names = Array.from({ length: 30 }, (_, i) => `Ann Lee ${i},${i % 3}`);
  upload(csv("people.csv", ["name,team", ...names].join("\n")));
  expect(await problem("Nothing to mark")).toBeTruthy();
  expect(screen.getByText("100/100")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Nearly every value in name is different" })).toBeTruthy();
  click("See the values that repeat most");
  expect(answerTitle()).toBe("Which values of name repeat most?");

  cleanup();
  render(<MemoryRouter><DataDocProvider><AppShell /></DataDocProvider></MemoryRouter>);
  upload(csv("people.csv", ["name,team", ...names, "Bo Lee,"].join("\n")));
  expect(await problem("1 blank cell in team")).toBeTruthy();
  expect(screen.getByText("Problem 1 of 1")).toBeTruthy();
  click("Next: good to know");
  expect(await problem("Nearly every value in name is different")).toBeTruthy();
  expect(screen.queryByText(/Problem \d of/)).toBeNull();
  expect(screen.getByText("97/100")).toBeTruthy();
});

it("home: an open note closes with Escape and a press elsewhere", () => {
  const open = () => fireEvent.click(screen.getByRole("button", { name: /^same as row 11/ }));
  open();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  open();
  fireEvent.pointerDown(screen.getByRole("dialog"));
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("waits for the AI without blocking the page", async () => {
  fetch.mockImplementation(() => new Promise(() => {}));
  askSample();
  ask("How many orders?");
  expect(await screen.findByText(/Gemini is writing the SQL for “How many orders\?”/)).toBeTruthy();
  click(QUESTIONS[0], strip());
  expect(answerTitle()).toBe(QUESTIONS[0]);
  click("Stop waiting");
  expect(screen.queryByText(/Gemini is writing/)).toBeNull();
  expect(box().value).toBe("How many orders?");
});

it("starter questions for a file of your own", async () => {
  upload(csv("shop.csv", "city,sales\nDallas,1\nDallas,2\nWaco,5\nWaco,7\n"));
  await problem("Nothing to mark");
  goTo("Ask");
  click("Which city has the highest average sales?", strip());
  expect(within(screen.getByRole("region", { name: "Query results" })).getAllByRole("cell")[0].textContent).toBe("Waco");
  expect(fetch).not.toHaveBeenCalled();
});

it("the sample opens on its first problem, with the rows and the cleaned result in place", async () => {
  openSample();
  expect(await problem("2 values in Unit Price look far too high")).toBeTruthy(); // The typos from the home page.
  click(/^12 blank cells in channel/);
  const rows = () => within(screen.getByRole("region", { name: "12 blank cells in channel" })).getAllByRole("row").slice(1);
  expect(rows()).toHaveLength(12);
  expect(rows()[0].textContent).toMatch(/^23ORD-1021/); // The row's number in the file.
  expect(within(rows()[0]).getByText("blank")).toBeTruthy();
  expect(screen.getByText("SELECT * FROM data WHERE channel IS NULL")).toBeTruthy();

  click("Without them (192)");
  expect(screen.getByText(/^192 of 204 rows are left.*Your file isn't changed/)).toBeTruthy();
  const cleaned = screen.getByRole("region", { name: /^Cleaned result/ });
  expect(within(cleaned).getAllByRole("row")).toHaveLength(13);
  expect(screen.getByText("First 12 of 192 rows")).toBeTruthy();
  click("Show 100");
  expect(within(cleaned).getAllByRole("row")).toHaveLength(101);
  expect(within(cleaned).queryByText("blank")).toBeNull();
});

it("walks through the problems to the question box", async () => {
  openSample();
  const titles = [];
  while (screen.queryByRole("button", { name: "Next problem" })) {
    titles.push(document.activeElement.textContent);
    click("Next problem");
  }
  expect(titles).toHaveLength(6);
  expect(titles[1]).toBe("2 values in revenue look far too high"); // Focus follows to the new title.
  expect(await problem("5 blank cells in region")).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Now ask a question" }));
  expect(box()).toBeTruthy();
  expect(screen.getByText("Nothing asked yet")).toBeTruthy(); // Looking at problems isn't asking.
});

it("filters the problems, and opens the first one left", async () => {
  openSample();
  const list = () => within(screen.getByRole("complementary", { name: "Problems in this file" })).getAllByRole("listitem");
  expect(list()).toHaveLength(7);
  click("Low 2");
  expect(list()).toHaveLength(2);
  expect(await problem("3 values in quantity aren't numbers")).toBeTruthy();
  click("All 7");
  click(/^4 rows repeat another row/);
  expect(await problem("4 rows repeat another row")).toBeTruthy();
  expect(screen.getAllByText(/, same as row \d+$/)).toHaveLength(4);
  goTo("Summary");
  goTo("Problems");
  expect(await problem("4 rows repeat another row")).toBeTruthy(); // Still open.
});

it("Edit in Ask runs the SQL there and puts it in the box", async () => {
  openSample();
  click(/^12 blank cells in channel/);
  click("Without them (192)");
  click("Edit in Ask");
  expect(screen.getByRole("heading", { name: "12 blank cells in channel: without them" })).toBeTruthy();
  expect(screen.getByText("First 12 of 192 rows")).toBeTruthy();
  expect(box().value).toBe("SELECT * FROM data WHERE channel IS NOT NULL");
  await waitFor(() => expect(document.activeElement).toBe(box()));
});

it("a mark on the whole sheet opens its problem", async () => {
  openSample();
  goTo("Data");
  const sheet = within(screen.getByRole("region", { name: "Rows from your file" }));
  expect(screen.getByText("First 12 of 204 rows")).toBeTruthy();
  click(/^west ?, spelled differently from most/, sheet);
  expect(await problem("Same region, different spelling")).toBeTruthy();
});

it("a file with nothing wrong gets 100/100 and a next step", async () => {
  upload(csv("clean.csv", "city,n\nDallas,1\nWaco,2\n"));
  expect(await problem("Nothing to mark")).toBeTruthy();
  expect(screen.getByText("100/100")).toBeTruthy();
  expect(screen.getByText(/All 2 rows and 2 columns/)).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Now ask a question" }));
  expect(box()).toBeTruthy();
});

it("a page without a file offers the sample", async () => {
  cleanup();
  render(<MemoryRouter initialEntries={["/insights"]}><DataDocProvider><AppShell /></DataDocProvider></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "No file is open yet" })).toBeTruthy();
  openSample();
  expect(await problem("2 values in Unit Price look far too high")).toBeTruthy();
});

it("a wrong address says so", () => {
  cleanup();
  render(<MemoryRouter initialEntries={["/nope"]}><DataDocProvider><AppShell /></DataDocProvider></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "There is no page here" })).toBeTruthy();
});

it("takes a file dropped on any page, and starts over with it", async () => {
  openSample();
  goTo("Summary");
  const target = screen.getByRole("contentinfo");
  fireEvent.dragOver(target, { dataTransfer: { types: ["text/plain"] } });
  expect(screen.queryByText(/We'll mark it up/)).toBeNull();
  fireEvent.dragOver(target, { dataTransfer: { types: ["Files"] } });
  expect(screen.getByText(/We'll mark it up/)).toBeTruthy();
  expect(screen.getByText(/in place of sample_retail_orders.csv/)).toBeTruthy();
  fireEvent.drop(target, { dataTransfer: { types: ["Files"], files: [csv("b.csv", "a,b\n1,x\n2,\n")] } });
  expect(screen.queryByText(/We'll mark it up/)).toBeNull();
  expect(await problem("1 blank cell in b")).toBeTruthy();
});

it("runs a suggested join", () => {
  openSample();
  goTo("Data");
  expect(screen.getByRole("heading", { name: "201 of your 204 rows find a match on customer_id" })).toBeTruthy();
  expect(screen.getByText(/3 rows without a match would be left out.*nothing is counted twice.*The result has 201 rows/)).toBeTruthy();
  click("Join them");
  expect(screen.getByRole("heading", { name: "Join customers on customer_id" })).toBeTruthy();
  expect(screen.getByText("First 12 of 201 rows")).toBeTruthy();
});

it("says what each column holds, and a problem there opens", async () => {
  openSample();
  goTo("Data");
  const row = (name) => screen.getByRole("heading", { level: 3, name }).closest("li");
  expect(row("order_id").textContent).toMatch(/ID for each row\. .*such as ORD-.*200 different values, no blanks/);
  expect(row("order_date").textContent).toMatch(/Date\..*2024-01-01 to 2024-12-29/);
  expect(row("revenue").textContent).toMatch(/Money\..*18 to 14,900Average 312.49/);
  expect(row("region").textContent).toMatch(/Category\..*West 86North 47.*2 other values 5.*6 different values, 5 blank \(2.5%\)/);
  click("Same region, different spelling", within(row("region")));
  expect(await problem("Same region, different spelling")).toBeTruthy();
});

it("compares averages, and warns when odd values pull them", async () => {
  openSample();
  goTo("Data");
  await waitFor(() => expect(newPlot).toHaveBeenCalled());
  expect(newPlot.mock.lastCall[1][0].text[0]).toBe("389.8");
  expect(screen.getByText(/can pull an average far up or down/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/^Average/), { target: { value: "quantity" } });
  expect(screen.queryByText(/can pull an average/)).toBeNull();
  fireEvent.change(screen.getByLabelText(/^by/), { target: { value: "channel" } });
  await waitFor(() => expect(newPlot.mock.lastCall[1][0].x).toHaveLength(3));
  click("Open it in Ask, with the SQL");
  expect(screen.getByRole("heading", { name: "Average quantity by channel" })).toBeTruthy();
});

it("warns when a join repeats rows", async () => {
  upload(csv("orders.csv", "order_id,team_id\n1,a\n2,b\n3,a\n"));
  await problem("Nothing to mark");
  goTo("Data");
  fireEvent.change(screen.getByLabelText("Second CSV file"), {
    target: { files: [csv("teams.csv", "team_id,member\na,Ann\na,Bob\nb,Cy\n")] },
  });
  expect(await screen.findByText(/Totals may be too high/)).toBeTruthy();
});

it("when the AI is missing, says so and keeps SQL working", async () => {
  askSample();
  ask("How many orders are there?");
  expect((await screen.findByRole("alert")).textContent).toMatch(/AI isn't set up on this site.*SQL still works.*five questions/);
  expect(box().value).toBe("How many orders are there?");

  ask("SELECT COUNT(*) AS n FROM data");
  expect(screen.getByText("1 row")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("Insights keeps the quality results when the AI fails, and can try again", async () => {
  openSample();
  goTo("Summary");
  expect(screen.getByText("59/100")).toBeTruthy();
  expect(screen.getByText(/^This sends Google Gemini .* first 5 rows/)).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled(); // Nothing leaves the browser until the button is pressed.
  click("Write AI summary");
  expect((await screen.findByRole("alert")).textContent).toMatch(/AI isn't set up/);
  expect(screen.getByText("59/100")).toBeTruthy();
  click(/^4 rows repeat another row/);
  expect(await problem("4 rows repeat another row")).toBeTruthy();
  goTo("Summary");
  expect(fetch).toHaveBeenCalledTimes(1);
  click("Write AI summary");
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  await screen.findByRole("alert");
});

it("shows the AI's words, its advice beside the problem, and runs a suggested question", async () => {
  fetch.mockImplementation(async (url) => url.endsWith("/insights")
    ? answer({
        summary: "Orders of 2024.", findings: ["Four regions."], suggested_queries: ["How many orders?"], key_stats: [{ icon: "📊", label: "Rows", value: "204" }],
        issue_advice: [{ issue: 1, explanation: "Totals are wrong.", steps: ["1. Look"] }],
      })
    : answer({ sql: "SELECT COUNT(*) AS n FROM data" }));
  openSample();
  goTo("Summary");
  click("Write AI summary");
  for (const text of ["Orders of 2024.", "Four regions.", "Totals are wrong.", "Look"]) expect(await screen.findByText(text)).toBeTruthy();
  expect(screen.queryByText(/📊/)).toBeNull();
  const sent = JSON.parse(fetch.mock.calls[0][1].body).quality.issues[0].description;
  expect(sent).toMatch(/channel/); // First in the AI's list, but not in the page's.
  expect(screen.getByText("Totals are wrong.").closest("li").textContent).toMatch(/^12 blank cells in channel/); // The issue it is about.

  click("How many orders?");
  expect(await screen.findByRole("heading", { name: "How many orders?" })).toBeTruthy();
  expect(screen.getByText(/Gemini wrote this SQL/)).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("an AI failure shows only on the page that asked", async () => {
  askSample();
  ask("How many orders are there?");
  await screen.findByRole("alert");
  goTo("Summary");
  expect(screen.queryByRole("alert")).toBeNull();
  goTo("Ask");
  expect(screen.getByRole("alert")).toBeTruthy();
});

it("downloads the report, with the queries in it", async () => {
  const saved = [];
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: (blob) => saved.push(blob) && "blob:x", revokeObjectURL: () => {} }));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  askSample();
  ask("SELECT COUNT(*) AS n FROM data");
  goTo("Summary");
  expect(screen.getByText(/your 1 query with the SQL/)).toBeTruthy();
  click("Download the report");
  expect(saved).toHaveLength(1);
  HTMLAnchorElement.prototype.click.mockRestore();
});

it("Insights for a new file never shows the previous file's answer", async () => {
  const replies = [];
  fetch.mockImplementation(() => new Promise((resolve) => replies.push((summary) => resolve(answer({ summary })))));
  upload(csv("old.csv", "id,v\n1,2\n2,3\n"));
  await problem("Nothing to mark");
  goTo("Summary");
  click("Write AI summary");
  await waitFor(() => expect(replies).toHaveLength(1));

  fireEvent.click(screen.getByRole("link", { name: /DataDoc/ }));
  upload(csv("new.csv", "id,w\n1,2\n2,3\n"));
  await problem("Nothing to mark");
  goTo("Summary");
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
  const dropZone = screen.getByRole("button", { name: /Drop a CSV anywhere/ });
  fireEvent.drop(dropZone, { dataTransfer: { files: [csv("report.xlsx", "x")] } });
  expect((await screen.findByRole("alert")).textContent).toMatch(/"report.xlsx" isn't a CSV file/);
  upload(csv("empty.csv", "only,headers"));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/a row of column names and at least one row of data/));
});

it("moves to the question box with / and Ctrl+K", () => {
  askSample();
  fireEvent.keyDown(document.body, { key: "/" });
  expect(document.activeElement).toBe(box());
  box().blur();
  fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
  expect(document.activeElement).toBe(box());
});

it("keeps the table and offers a retry when the chart library fails to load", async () => {
  loadPlotly.mockRejectedValueOnce(new Error("offline"));
  askSample();
  click(QUESTIONS[1]);
  expect(await screen.findByText(/The chart couldn't load/)).toBeTruthy();
  expect(screen.getByRole("region", { name: "Query results" })).toBeTruthy();
  click("Try again");
  await waitFor(() => expect(newPlot).toHaveBeenCalledTimes(1));
  expect(screen.queryByText(/The chart couldn't load/)).toBeNull();
});

it("an AI answer of the wrong shape can't break the page", async () => {
  fetch.mockImplementation(async () => answer({ sql: "SELECT * FROM data", explanation: { a: 1 }, chart_type: ["x"], chart_config: { x_column: {}, title: {} } }));
  askSample();
  ask("Show everything");
  expect(await screen.findByRole("heading", { name: "Show everything" })).toBeTruthy();
  expect(screen.getByText("First 12 of 204 rows")).toBeTruthy();
});

it("a page that crashes keeps the loaded file", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  loadPlotly.mockImplementation(() => { throw new Error("crash"); });
  askSample();
  click(QUESTIONS[1]);
  expect(screen.getByRole("alert").textContent).toMatch(/file and query history are still here/);
  loadPlotly.mockResolvedValue({ newPlot, purge: vi.fn() });
  click("Try again");
  expect(screen.getByRole("heading", { name: QUESTIONS[1] })).toBeTruthy();
});

it("shows that a file is being read", async () => {
  upload(Object.assign(new File(["x"], "big.csv"), { arrayBuffer: () => new Promise(() => {}) }));
  expect(await screen.findByText(/Reading big.csv/)).toBeTruthy();
});

it("lists rows that don't fit the header, without offering a fix", async () => {
  upload(csv("bad.csv", "name;city\nSmith; John;Dallas\nAna;Austin\nBo;Waco\n"));
  expect(await problem("1 row has more cells than the header")).toBeTruthy();
  expect(screen.getByText(/In technical terms: 1 row has more cells than the header \(line 2\)/)).toBeTruthy();
  expect(screen.getByText(/separated by semicolons/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Without/ })).toBeNull();
  expect(screen.getByText(/can't clean this one for you/)).toBeTruthy();
  expect(screen.getByRole("rowheader", { name: "2" })).toBeTruthy();
  expect(screen.getByText("Dallas")).toBeTruthy();
});

it("a wrong delimiter can be changed on Problems, which reads the same file again", async () => {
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
  await problem("Nothing to mark");
  goTo("Ask");
  ask("SELECT MAX(year) AS y FROM data");
  expect((await screen.findByText("2024")).tagName).toBe("DD");
});
