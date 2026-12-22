import { localDay } from "./reportDates";
import Papa from "papaparse";
import { apiRequest } from "@/services/apiClient/apiClient";
import type { Filters } from "./ReportFilters";
import { header } from "./spreadsheet";

export interface StatementRow {
  date: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER_IN" | "TRANSFER_OUT";
  description: string;
  amount: string;
  category: string;
  source: string;
  payment: string;
}

interface Page {
  revision: string;
  hasMore: boolean;
  rows: StatementRow[];
}

export class StatementError extends Error {}

export async function loadStatement(filters: Filters, signal: AbortSignal) {
  const query: Record<string, string> = {};
  for (const field of ["sourceId", "categoryId", "paymentId", "type", "from", "to"] as const) {
    const value = filters[field];
    if (value) query[field] = value;
  }
  const rows: StatementRow[] = [];
  let revision: string | undefined;
  for (let page = 0; ; page++) {
    signal.throwIfAborted();
    const data = await apiRequest<Page>("/transactions/statement", {
      query: { ...query, page: String(page) }, signal,
    });
    if (typeof data.revision !== "string" || typeof data.hasMore !== "boolean" ||
        !Array.isArray(data.rows) || (data.hasMore && !data.rows.length)) throw new Error("Invalid statement");
    if (revision !== undefined && revision !== data.revision) {
      throw new StatementError("Your transactions changed during export. Download again for an updated statement.");
    }
    revision = data.revision;
    rows.push(...data.rows);
    if (!data.hasMore) break;
  }
  if (!rows.length) throw new StatementError("No transactions match these filters.");
  return rows;
}

export function totals(rows: StatementRow[]) {
  const result = { INCOME: 0n, EXPENSE: 0n };
  for (const row of rows) {
    if (row.type === "INCOME" || row.type === "EXPENSE") result[row.type] += BigInt(row.amount.replace(".", ""));
  }
  return result;
}

export function money(paise: bigint) {
  return (paise / 100n).toLocaleString("en-IN") + "." + String(paise % 100n).padStart(2, "0");
}

// The spreadsheet importer permits plain text only. Keep unsafe cells inert in other spreadsheet apps too.
function spreadsheetText(value: string) {
  const plain = value.replace(/[\p{Cc}\p{Cf}]/gu, " ").replaceAll("<", "＜").replaceAll(">", "＞").trim();
  return /^[=+@\-＝＋＠－]/u.test(plain) ? "'" + plain : plain;
}

export function statementCsv(rows: StatementRow[]) {
  return "\uFEFF" + Papa.unparse([header, ...rows.map(row => [
    localDay(row.date), { INCOME: "Income", EXPENSE: "Expense", TRANSFER_IN: "Transfer In", TRANSFER_OUT: "Transfer Out" }[row.type],
    spreadsheetText(row.description), row.amount, spreadsheetText(row.source),
    spreadsheetText(row.category), spreadsheetText(row.payment),
  ])], { escapeFormulae: true, newline: "\r\n" });
}

export async function importFiles(rows: StatementRow[]) {
  const { ZipWriter, BlobWriter, TextReader } = await import("@zip.js/zip.js/index-native.js");
  const zip = new ZipWriter(new BlobWriter("application/zip"), { useWebWorkers: false, level: 0 });
  for (let i = 0; i < rows.length; i += 100) {
    const name = "transactions-" + String(1 + i / 100).padStart(4, "0") + ".csv";
    await zip.add(name, new TextReader(statementCsv(rows.slice(i, i + 100))));
  }
  return zip.close();
}
