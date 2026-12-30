import { expect, it } from "vitest";
import { buildDataset } from "./dataset.js";
import { generateMarkdownReport } from "./reportExport.js";

const { rows, ...data } = buildDataset("id,<b>x</b>\n1,2\n2,\n3,4", "my_file.csv");
const session = { ...data, rowCount: rows.length, queryHistory: [], insights: null };

it("reports counts, and says when a part is empty", () => {
  const md = generateMarkdownReport(session);
  expect(md).toContain("# Data report: my\\_file.csv");
  expect(md).toMatch(/3 rows, 2 columns\. Quality score \d+ of 100: 1 high, 0 medium and 0 low/);
  expect(md).toContain("- \\<b\\>x\\</b\\>: number");
  expect(md).toContain("None run.");
  expect(md).toContain("Not requested.");
});

it("keeps backticks in SQL inside the code block, and writes insights as text", () => {
  const sql = "SELECT '```' AS f FROM data";
  const md = generateMarkdownReport({
    ...session,
    queryHistory: [{ question: "Q", sql, result: { rows: [{}] } }],
    insights: { summary: "All good.", key_stats: [{ label: "Rows", value: "3" }], findings: ["One"], advice: [{ issue: { description: "d" }, explanation: "why", steps: ["do"] }] },
  });
  expect(md).toContain(`\`\`\`\`sql\n${sql}\n\`\`\`\``);
  expect(md).toContain("1 row\n");
  expect(md).toMatch(/All good\.[\s\S]*- Rows: 3[\s\S]*### d[\s\S]*why[\s\S]*- do/);
  expect(md).not.toContain("{");
});
