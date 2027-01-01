import { describe, expect, it } from "vitest";
import { buildDataset } from "./dataset.js";
import { locateIssue } from "./dataQuality.js";
import { gradeLine, plainIssue, rowsLeft } from "./issueText.js";
import { issueFacts, marksFor, viewIssue } from "./issueView.js";
import { getSampleOrdersCsv, SAMPLE_FILE_NAME } from "./sampleData.js";
import { isMissing } from "./values.js";

const sample = buildDataset(getSampleOrdersCsv(), SAMPLE_FILE_NAME);

/** One file with every kind of problem, a blank line and a cell over two lines, so row numbers aren't just index + 2. */
function messyCsv() {
  const lines = Array.from({ length: 60 }, (_, i) => {
    const day = String((i % 12) + 1).padStart(2, "0");
    const amount = i === 5 ? "99999" : i === 6 ? "007" : i === 7 ? "n/a" : i === 8 ? "null" : String(10 + (i % 7));
    const when = i % 2 ? `25/${day}/2024` : `${day}/25/2024`;
    return `${i},${amount},${when},${["Red", "red ", "Red", "Blue"][i % 4]},Text ${i} here,${i % 9 ? "ok" : ""}`.replace("red ", '"red "');
  });
  lines[3] = '3,12,25/04/2024,Blue,"Text 3\nover two lines",ok';
  lines.splice(20, 0, "", lines[10], lines[10]);
  lines.push("60,12,01/25/2024,Red,Short row", "61,12,25/01/2024,Red,Long row,ok,more,cells");
  return `row,amount,when,colour,words,last\n${lines.join("\n")}\n`;
}
const messy = buildDataset(messyCsv(), "messy.csv");
const issuesOf = (d) => d.qualityReport.issues;
const find = (d, kind, column) => issuesOf(d).find((i) => i.issue === kind && (!column || i.column === column));
const WHOLE_COLUMN = ["inconsistent_categories", "high_cardinality"];

describe("marks", () => {
  it("the messy file has every kind of issue", () => {
    expect(new Set(issuesOf(messy).map((i) => i.issue))).toEqual(
      new Set(["missing", "duplicates", "type_mismatch", "leading_zero", "mixed_date_order", "outlier", "inconsistent_categories", "high_cardinality", "extra_cells", "short_rows"])
    );
  });

  for (const [name, d] of [["sample", sample], ["messy", messy]]) {
    for (const issue of issuesOf(d).filter((i) => !WHOLE_COLUMN.includes(i.issue))) {
      it(`${name}: finds as many rows as "${issue.id}" counted`, () => {
        expect(locateIssue(issue, d.rows, d.columns, d.rowLines).rows).toHaveLength(issue.affectedRows);
      });
    }
  }

  it("marks the unusual spellings of a column, not its usual ones", () => {
    const marks = marksFor([find(sample, "inconsistent_categories")], sample);
    expect(new Set(marks.map((m) => sample.rows[m.row].region))).toEqual(new Set(["west", "East "]));
    expect(marks).toHaveLength(5);
  });

  it("works on the first rows alone, which gives the same marks for them", () => {
    const top = { rows: messy.rows.slice(0, 30), columns: messy.columns, rowLines: messy.rowLines };
    expect(marksFor(issuesOf(messy), top)).toEqual(marksFor(issuesOf(messy), messy).filter((m) => m.row < 30));
  });

  it("marks only the extra cells that hold something", () => {
    const marks = marksFor([find(messy, "extra_cells")], messy);
    expect(marks.map((m) => messy.rows[m.row][m.column])).toEqual(["more", "cells"]);
  });
});

describe("the view of an issue", () => {
  it("knows the file's own row numbers, past blank lines and cells over two lines", () => {
    const text = messyCsv().split("\n");
    const view = viewIssue(find(messy, "outlier", "amount"), messy);
    expect(view.numbers).toHaveLength(1);
    expect(text[view.numbers[0] - 1]).toContain("99999");
    const blank = viewIssue(find(messy, "missing", "amount"), messy);
    expect(text[blank.numbers[0] - 1]).toContain("null");
  });

  it("every row it shows is the file's row with that number", () => {
    for (const d of [sample, messy]) {
      for (const issue of issuesOf(d)) {
        const { rows, numbers, columns } = viewIssue(issue, d);
        if (columns.join() !== d.columns.join()) continue;
        rows.forEach((row, i) => expect(d.rows[d.rowLines.indexOf(numbers[i])], issue.id).toEqual(row));
      }
    }
  });

  it("shows each repeat under the row it copies", () => {
    const issue = find(sample, "duplicates");
    const { rows, numbers, marks, total } = viewIssue(issue, sample);
    expect(total).toBe(8);
    expect(marks).toHaveLength(issue.affectedRows);
    expect(marks[0]).toMatchObject({ row: 1, column: null, type: "strike", says: `same as row ${numbers[0]}` });
    expect(rows[1]).toEqual(rows[0]);
    expect(viewIssue(find(messy, "duplicates"), messy).marks.map((m) => m.row)).toEqual([1, 2]);
  });

  it("marks only the rows that ended early, not other blank last cells", () => {
    const view = viewIssue(find(messy, "short_rows"), messy);
    expect(view.total).toBeGreaterThan(1);
    expect(view.marks.map((m) => view.rows[m.row].words)).toEqual(["Short row"]);
  });

  it("lists where marked values are", () => {
    const { rows, numbers, marks } = viewIssue(find(sample, "type_mismatch"), sample);
    expect(rows.map((r) => r.quantity)).toEqual(["two", "N/A"]);
    expect(marks).toHaveLength(2);
    for (const line of numbers[0].split(", ")) expect(sample.rows[line - 2].quantity).toBe("two");
  });

  it("the cleaned result has as many rows as rowsLeft() says", () => {
    for (const d of [sample, messy]) {
      for (const issue of issuesOf(d)) {
        const left = rowsLeft(issue, d.rows.length);
        if (left !== null) expect(viewIssue(issue, d, { cleaned: true }).total, issue.id).toBe(left);
      }
    }
  });
});

describe("plainIssue", () => {
  const words = (d, kind, column) => {
    const issue = find(d, kind, column);
    return plainIssue(issue, issueFacts(issue, d, d.columnProfile));
  };

  it("says what is wrong in the sample", () => {
    expect(issuesOf(sample).map((i) => plainIssue(i).title)).toEqual([
      "2 values in Unit Price look far too high",
      "2 values in revenue look far too high",
      "Same region, different spelling",
      "4 rows repeat another row",
      "12 blank cells in channel",
      "3 values in quantity aren't numbers",
      "5 blank cells in region",
    ]);
    expect(words(sample, "outlier", "Unit Price").reason).toMatch(/^6400 and 14900 stand out: a typical value is 79\./);
    expect(words(sample, "inconsistent_categories").reason).toMatch(/^“West” and “west” count as different groups/);
    expect(words(sample, "type_mismatch").reason).toContain("“two” and “N/A” can't be added up");
  });

  it("uses the singular, and shows hidden spaces", () => {
    expect(words(messy, "extra_cells").title).toBe("1 row has more cells than the header");
    expect(words(messy, "short_rows").title).toBe("1 row has fewer cells than the header");
    expect(words(messy, "leading_zero").title).toBe("1 number in amount starts with a zero");
    expect(words(messy, "type_mismatch").title).toBe("1 value in amount isn't a number");
    expect(words(messy, "missing", "amount").reason).toMatch(/averages of amount skip them/);
    expect(words(messy, "missing", "amount").title).toBe("1 blank cell in amount");
    expect(words(messy, "inconsistent_categories").reason).toContain("“red␣” count as different groups. Capitals and spaces at either end (shown as ␣)");
  });

  it("offers a cleaned view exactly where the issue has a second query, and never claims to change the file", () => {
    for (const issue of [...issuesOf(sample), ...issuesOf(messy)]) {
      const { fix, fixNote, technical, reason } = plainIssue(issue);
      expect(Boolean(fix), issue.id).toBe(issue.sql !== issue.viewSql);
      if (fix) expect(fixNote).toMatch(/Your file isn't changed\.$/);
      expect(reason.length).toBeGreaterThan(20);
      expect(technical).toBe(issue.description);
    }
  });

  it("a column with nothing in it", () => {
    const d = buildDataset("a,b\n1,\n2,\n3,null\n", "a.csv");
    expect(d.rows.every((r) => isMissing(r.b))).toBe(true);
    expect(plainIssue(find(d, "missing", "b")).title).toBe("Every row is blank in b");
  });
});

describe("one row that ended early", () => {
  // The last column is also blank in row 4, where the cell is there.
  const d = buildDataset("a,b,c,d\nx,1,2,3\ny\nz,5,6,\nw,8,9,1\n", "a.csv");
  it("is one problem, and only the other blank counts as a blank", () => {
    expect(issuesOf(d).map((i) => plainIssue(i).title)).toEqual(["1 blank cell in d", "1 row has fewer cells than the header"]);
  });
  it("is shown among the blanks without a mark, and counted in what is left", () => {
    const issue = find(d, "missing", "d");
    const view = viewIssue(issue, d);
    expect(view.numbers).toEqual([3, 4]);
    expect(view.marks.map((m) => m.row)).toEqual([1]);
    expect(plainIssue(issue).rowsNote).toMatch(/end early/);
    expect(viewIssue(issue, d, { cleaned: true }).total).toBe(rowsLeft(issue, d.rows.length));
  });
});

describe("joined spellings", () => {
  it("are named the way most rows write them", () => {
    const view = viewIssue(find(sample, "inconsistent_categories"), sample, { cleaned: true });
    expect(view.names.map((n) => n ?? "")).toEqual(["West", "North", "South", "East", ""]);
  });
});

describe("gradeLine", () => {
  it("adds up to the score", () => {
    expect(gradeLine(sample.qualityReport.summary)).toBe("100, less 5 medium problems × 7 and 2 low × 3 = 59.");
    expect(sample.qualityReport.score).toBe(100 - 5 * 7 - 2 * 3);
    expect(gradeLine({ high: 9, medium: 1, low: 1, info: 2, score: 0 })).toBe("100, less 9 high problems × 15, 1 medium × 7 and 1 low × 3 = 0, the lowest there is.");
    expect(gradeLine({ high: 0, medium: 0, low: 0 })).toMatch(/nothing was taken off/);
  });
});
