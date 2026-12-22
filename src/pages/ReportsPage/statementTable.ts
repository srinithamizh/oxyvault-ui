import { localDay } from "./reportDates";
import { totals, type StatementRow } from "./statement";

const clean = (value: string) => value.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ");

// The API returns the filtered ledger in chronological order, including across pages.
export function statementTable(rows: StatementRow[]) {
  const summary = totals(rows);
  let balance = 0n;
  let debits = 0n;
  let credits = 0n;
  const body = rows.map(row => {
    const debit = row.type === "EXPENSE" || row.type === "TRANSFER_OUT";
    const amount = BigInt(row.amount.replace(".", ""));
    if (debit) debits += amount;
    else credits += amount;
    balance = credits - debits;
    const source = clean(row.source);
    const method = clean(row.payment).trim();
    const payment = method && source.trim().toLowerCase() !== method.toLowerCase()
      ? source + " · " + method : source;
    return [
      localDay(row.date).split("-").reverse().join("-"), clean(row.description), clean(row.category), payment,
      debit ? amount.toString() : "", debit ? "" : amount.toString(), balance.toString(),
    ];
  });
  body.push(["Total", "", "", "", debits.toString(), credits.toString(), balance.toString()]);
  return { body, summary, balance };
}
