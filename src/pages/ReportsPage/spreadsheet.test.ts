import { Uint8ArrayWriter, ZipWriter, TextReader } from "@zip.js/zip.js/index-native.js";
import { header, readSpreadsheet } from "./spreadsheet";
import { csvTemplate, prepareRows } from "./importRows";
import { testSources } from "@/test/fixtures/sources";

const csv = header.join(",") + "\r\n";
const row = ["2025-07-01", "Expense", "Lunch", "50.25", "Cash", "Food", "Cash"];
const prepare = (rows: string[][]) => prepareRows(rows, testSources, [
  { name: "Food", id: "food", type: "expense" }, { name: "Salary", id: "salary", type: "income" },
], []);

function file(data: string | Uint8Array, name = "rows.csv") {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return { name, size: bytes.length, arrayBuffer: async () => bytes.buffer } as File;
}

it("preserves CSV quoting, exact amounts and mixed income and expense", async () => {
  const result = prepare(await readSpreadsheet(file(csv + row.join(",") +
    '\r\n2025-07-02,Income,"Salary, July",200.00,Cash,Salary,')));
  expect(result.rows.map(r => r.request)).toMatchObject([
    { amount: "50.25", type: "EXPENSE", categoryId: "food" },
    { amount: "200.00", type: "INCOME", description: "Salary, July", categoryId: "salary" },
  ]);
});

it.each(["<b>markup</b>", "=1+1", " @name", "+1", "-1", "\ttext", "\u202Ehidden"])(
  "rejects unsafe spreadsheet text %s", value => {
    expect(() => prepare([[...row.slice(0, 2), value, ...row.slice(3)]])).toThrow("Row 2");
  },
);

it.each([[0, "2025-02-30"], [3, "1e3"], [3, "1.222"], [4, "Unknown"]] as const)(
  "rejects invalid column %s with %s", (index, value) => {
    expect(() => prepare([row.map((v, i) => i === index ? value : v)])).toThrow("Row 2");
  },
);

it("rejects renamed, oversized and excessive files", async () => {
  await expect(readSpreadsheet(file(csv, "data.xlsx"))).rejects.toThrow();
  await expect(readSpreadsheet(file("x".repeat(524289)))).rejects.toThrow("512");
  await expect(readSpreadsheet(file(csv + (row.join(",") + "\r\n").repeat(101)))).rejects.toThrow("100");
});

async function xlsx(extra = "") {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false, level: 0 });
  const sheet = [header, row].map((cells, i) => "<row>" + cells.map((v, j) =>
    '<c t="inlineStr" r="' + "ABCDEFG"[j] + (i + 1) + '"><is><t>' + v + "</t></is></c>").join("") + "</row>").join("");
  await zip.add("[Content_Types].xml", new TextReader("<Types>spreadsheetml.sheet.main+xml</Types>"));
  await zip.add("xl/workbook.xml", new TextReader("<workbook><sheets><sheet/></sheets></workbook>"));
  await zip.add("xl/worksheets/sheet1.xml", new TextReader("<worksheet>" + sheet + extra + "</worksheet>"));
  return file(await zip.close(), "rows.xlsx");
}

it("reads XLSX plain cells and rejects formulas and unsafe XML", async () => {
  expect(await readSpreadsheet(await xlsx())).toEqual([row]);
  await expect(readSpreadsheet(await xlsx("<f>1+1</f>"))).rejects.toThrow("formulas");
  await expect(readSpreadsheet(await xlsx("<!DOCTYPE foo>"))).rejects.toThrow("Unsafe XML");
});

it("matches the old template to a saved expense category without editing the CSV", async () => {
  const categories = [{ name: "Groceries", id: "g", type: "expense" as const },
    { name: "Food", id: "other", type: "income" as const }];
  const fields = await readSpreadsheet(file(csv + row.join(",") + "\r\n" + row.join(",")));
  const review = prepareRows(fields, testSources, categories, []);
  expect(review.rows).toEqual([]);
  expect(review.matches).toHaveLength(1);
  const [match] = review.matches;
  expect(match.label).toContain("was not found");
  const selections = new Map([[match.key, "other"]]);
  expect(prepareRows(fields, testSources, categories, [], selections).rows).toEqual([]);
  selections.set(match.key, "g");
  expect(prepareRows(fields, testSources, categories, [], selections).rows.map(r => r.request.categoryId)).toEqual(["g", "g"]);
});

it("requires explicit selection for ambiguous names and normalizes whitespace", () => {
  const options = ["Food", " Food "].map((name, i) => ({ id: String(i), name, type: "expense" as const }));
  const review = prepareRows([row], testSources, options, []);
  expect(review.matches[0].label).toContain("multiple");
  expect(review.rows).toEqual([]);
  const selected = new Map([[review.matches[0].key, "1"]]);
  expect(prepareRows([row], testSources, options, [], selected).rows[0].request.categoryId).toBe("1");
});

it("round-trips a template with safe, account-specific categories", async () => {
  const categories = [{ name: "Pay", id: "a", type: "income" as const },
    { name: "=1+1", id: "b", type: "expense" as const },
    { name: "Food, dining", id: "c", type: "expense" as const }];
  const fields = await readSpreadsheet(file(csvTemplate(categories)));
  expect(prepareRows(fields, testSources, categories, []).rows.map(r => r.request.categoryId)).toEqual(["a", "c"]);
});
