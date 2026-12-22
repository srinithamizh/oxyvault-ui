import { apiRequest } from "@/services/apiClient/apiClient";
import { prepareRows } from "./importRows";
import { readSpreadsheet } from "./spreadsheet";
import { importFiles, loadStatement, money, statementCsv, totals, type StatementRow } from "./statement";
import { testSources } from "@/test/fixtures/sources";

vi.mock("@/services/apiClient/apiClient", () => ({ apiRequest: vi.fn() }));

const row: StatementRow = {
  date: new Date(2025, 3, 1, 0, 10).toISOString(), type: "INCOME", amount: "9007199254740993.99",
  source: "Cash", category: "Pay", payment: "Cash", description: 'A "quoted", item',
};
const expense = { ...row, type: "EXPENSE" as const, amount: "12.35", category: "Food" };

it("requests every page using only the applied filters and keeps exact decimal totals", async () => {
  const filters = { from: row.date, to: row.date, type: "INCOME" as const,
    sourceId: "src", categoryId: "cat", paymentId: "pay" };
  vi.mocked(apiRequest)
    .mockResolvedValueOnce({ rows: [row], revision: "123", hasMore: true })
    .mockResolvedValueOnce({ rows: [{ ...row, amount: "0.02" }], revision: "123", hasMore: false });
  const signal = new AbortController().signal;
  const rows = await loadStatement(filters, signal);
  for (const page of ["0", "1"]) {
    expect(apiRequest).toHaveBeenCalledWith("/transactions/statement", { signal, query: { ...filters, page } });
  }
  expect(money(totals(rows).INCOME)).toBe("9,00,71,99,25,47,40,994.01");
  expect(totals(rows).EXPENSE).toBe(0n);
});

it("does not combine two revisions or produce an empty statement", async () => {
  vi.mocked(apiRequest)
    .mockResolvedValueOnce({ rows: [row], revision: "1", hasMore: true })
    .mockResolvedValueOnce({ rows: [expense], revision: "2", hasMore: false })
    .mockResolvedValueOnce({ rows: [], revision: "2", hasMore: false });
  await expect(loadStatement({}, new AbortController().signal)).rejects.toThrow("changed");
  await expect(loadStatement({}, new AbortController().signal)).rejects.toThrow("No transactions");
});

it("reimports exported CSV with local dates, escaped values, both types and precise amounts", async () => {
  const csv = new File([statementCsv([row, expense])], "statement.csv");
  const fields = await readSpreadsheet(csv);
  expect(fields[0]).toEqual(["2025-04-01", "Income", row.description, row.amount, "Cash", "Pay", "Cash"]);
  const { rows } = prepareRows(fields, testSources, [
    { id: "pay", name: "Pay", type: "income" }, { id: "food", name: "Food", type: "expense" },
  ], []);
  expect(rows.map(r => r.request)).toMatchObject([
    { amount: row.amount, type: "INCOME", categoryId: "pay" },
    { amount: expense.amount, type: "EXPENSE", categoryId: "food" },
  ]);
});

it("neutralizes spreadsheet formulas and markup without adding columns", async () => {
  const csv = statementCsv([{ ...row, description: " =1+1", category: "@value", source: "<cash>" }]);
  const fields = await readSpreadsheet(new File([csv], "statement.csv"));
  expect(fields[0]).toHaveLength(7);
  expect(fields[0][2]).toBe("'=1+1");
  expect(fields[0][4]).toBe("＜cash＞");
  expect(fields[0][5]).toBe("'@value");
});

it("splits reimport downloads into ordered CSV files with at most 100 transactions", async () => {
  const { BlobReader, TextWriter, ZipReader } = await import("@zip.js/zip.js/index-native.js");
  const archive = await importFiles([...Array<StatementRow>(100).fill(row), expense]);
  const reader = new ZipReader(new BlobReader(archive), { useWebWorkers: false });
  const entries = await reader.getEntries();
  expect(entries.map(e => e.filename)).toEqual(["transactions-0001.csv", "transactions-0002.csv"]);
  for (const [index, entry] of entries.entries()) {
    if (entry.directory) throw new Error("Unexpected directory");
    const csv = await entry.getData(new TextWriter());
    const rows = await readSpreadsheet(new File([csv], entry.filename));
    expect(rows).toHaveLength(index === 0 ? 100 : 1);
    expect(rows[0][1]).toBe(index === 0 ? "Income" : "Expense");
  }
  await reader.close();
});

it("carries the filtered balance through a debit, recovery and final total without rounding", async () => {
  const { statementTable } = await import("./statementTable");
  const { body, balance } = statementTable([
    expense, { ...row, amount: "12.34", source: "HDFC Bank", payment: "UPI" }, { ...row, amount: "0.05" },
  ]);
  expect(body[0]).toEqual(["01-04-2025", expense.description, "Food", "Cash", "1235", "", "-1235"]);
  expect(body[1].slice(3)).toEqual(["HDFC Bank · UPI", "", "1234", "-1"]);
  expect(body[2][6]).toBe("4");
  expect(balance).toBe(4n);
  expect(body[3]).toEqual(["Total", "", "", "", "1235", "1239", "4"]);
});

it("includes both transfer legs in statement columns without inflating income or expense", async () => {
  const { statementTable } = await import("./statementTable");
  const outgoing = { ...expense, type: "TRANSFER_OUT" as const, category: "Transfer", payment: "" };
  const incoming = { ...outgoing, type: "TRANSFER_IN" as const, source: "Bank" };
  const report = statementTable([outgoing, incoming]);
  expect(report.summary).toEqual({ INCOME: 0n, EXPENSE: 0n });
  expect(report.body[2].slice(4)).toEqual(["1235", "1235", "0"]);
  expect(statementTable([outgoing]).balance).toBe(-1235n);
  expect(statementTable([incoming]).balance).toBe(1235n);
  expect(statementCsv([outgoing, incoming])).toContain("Transfer Out");
  expect(statementCsv([incoming])).toContain("Transfer In");
});
