import { useState } from "react";
import { FiDownload } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { useSources } from "@/hooks/useSources/useSources";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import { ApiError, apiRequest } from "@/services/apiClient/apiClient";
import { header, ImportError, readSpreadsheet } from "./spreadsheet";
import { csvTemplate, prepareRows } from "./importRows";

type Rows = ReturnType<typeof prepareRows>["rows"];

function total(rows: Rows, type: string) {
  const sum = rows.reduce((value, { request }) => {
    const [whole, fraction = ""] = request.amount.split(".");
    return request.type === type ? value + BigInt(whole + fraction.padEnd(2, "0")) : value;
  }, 0n);
  return "₹" + (sum / 100n).toLocaleString("en-IN") + "." + String(sum % 100n).padStart(2, "0");
}

function saveError(error: unknown) {
  if (!(error instanceof ApiError)) return "Could not confirm the import. Check Reports before retrying.";
  if (error.status === 429) return "Too many imports. Try again in a minute.";
  if (error.status === 409) {
    if ((error.body as { message?: string })?.message === "This batch was already imported.") return "This batch was already imported.";
    return "Check available balances in file order and confirm the category types. No rows were saved.";
  }
  if (error.status === 413) return "The batch is too large. Split it into smaller files.";
  return "Import failed. Check the file and your saved sources, categories and payment methods.";
}

export default function ImportDialog({ close, saved }: { close: () => void; saved: (count: number) => void }) {
  const { sources } = useSources();
  const { methods } = usePaymentMethods();
  const { categories, loading, error: categoryError, reloadCategories } = useTransactionCategories();
  const [fields, setFields] = useState<string[][]>([]);
  const [selections, setSelections] = useState(new Map<string, string>());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const importable = fields.filter(row => !/^Transfer (In|Out)$/i.test(row[1]?.trim()));
  const skipped = fields.length - importable.length;

  function review() {
    try {
      return { ...prepareRows(importable, sources, categories, methods, selections), problem: "" };
    } catch (err) {
      return { rows: [], matches: [], problem: err instanceof ImportError ? err.message : "Check the transaction file." };
    }
  }
  const { rows, matches, problem } = review();
  const unavailable = loading || categoryError === "load";

  async function select(file?: File) {
    setFields([]);
    setSelections(new Map());
    setError("");
    if (!file) return;
    setBusy(true);
    try {
      setFields(await readSpreadsheet(file));
    } catch (err) {
      setError(err instanceof ImportError ? err.message : "Cannot read this file. Use UTF-8 CSV or a valid XLSX workbook.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!rows.length || busy || unavailable) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("/transactions/import", {
        method: "POST", expectedStatus: 201, body: { rows: rows.map(row => row.request) },
      });
      saved(rows.length);
    } catch (err) {
      setError(saveError(err));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title="Import transactions" onClose={() => { if (!busy) close(); }}>
    <div className="space-y-4 text-sm">
      <p>Choose a UTF-8 CSV or single-sheet XLSX file with up to 100 rows (512 KiB). Only confirmed rows are sent to OxyVault.</p>
      <div className="space-y-2 rounded-xl bg-surface-2 p-3">
        <a className="inline-flex items-center gap-2 font-semibold text-accent-dark" download="transactions.csv"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csvTemplate(categories))}><FiDownload /> Download CSV template</a>
        <p className="text-xs text-muted">Replace the examples with your own data. Use YYYY-MM-DD dates, positive INR amounts and existing source, category and payment names. List transactions in posting order.</p>
        <p className="text-xs font-semibold">{header.join(" · ")}</p>
      </div>
      <input aria-label="Transaction file" className="w-full min-w-0 rounded-xl border border-dashed border-border p-3 file:mr-3 file:cursor-pointer file:font-semibold file:text-accent-dark"
        type="file" accept=".csv,.xlsx" disabled={busy} onChange={e => void select(e.target.files?.[0])} />
      {skipped > 0 && <p role="status">Skipped {skipped} transfer rows. Record account movements in Transfers.</p>}
      {loading && <p role="status">Loading categories…</p>}
      {categoryError === "load" && <p role="alert">Could not load categories.
        <Button variant="ghost" onClick={() => void reloadCategories()}>Try again</Button>
      </p>}
      {!unavailable && matches.length > 0 && <div className="space-y-3">
        <p className="font-semibold">Match categories</p>
        <p className="text-xs text-muted">Each choice applies to all rows with the same category name and transaction type in this file.</p>
        {matches.map(({ key, label, choices, selected }) =>
          <label key={key} className="block space-y-1 [overflow-wrap:anywhere]">
            <span>{label}</span>
            {choices.length ? <select value={selected} disabled={busy}
              className="block w-full rounded-lg border border-border bg-surface p-2 text-fg"
              onChange={e => { setError(""); setSelections(new Map(selections).set(key, e.target.value)); }}>
              <option value="">Choose a category</option>
              {choices.map(c => <option key={c.id} value={c.id}>{c.name}
                {choices.some(other => other.id !== c.id && other.name === c.name) ? " · " + c.id.slice(0, 8) : ""}
              </option>)}
            </select> : <span className="block text-muted">Add a category of this type in Settings → Transaction Categories, then retry.</span>}
          </label>)}
      </div>}
      {rows.length > 0 && <>
        <div className="flex flex-wrap justify-between gap-2 font-semibold">
          <span>Income {total(rows, "INCOME")}</span><span>Expense {total(rows, "EXPENSE")}</span>
        </div>
        <ol aria-label="Transaction preview" className="max-h-[32dvh] divide-y divide-border overflow-auto rounded-xl border border-border">
          {rows.map(({ values: [day, type, description, amount, source, category, method] }, i) =>
            <li key={i} className="space-y-1 p-3 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap justify-between gap-2 font-semibold">
                <span>{description}</span><span>{type === "INCOME" ? "+" : "−"}₹{amount}</span>
              </div>
              <p className="text-xs text-muted">{day} · {source} · {category} · {method}</p>
            </li>)}
        </ol>
        <p className="text-xs text-muted">Review every row. Repeated rows within this file will be saved separately.</p>
      </>}
      {(error || problem) && <p role="alert" className="text-danger">{error || problem}</p>}
      <div className="modal-actions">
        <Button variant="secondary" disabled={busy} onClick={close}>Cancel</Button>
        <Button disabled={!rows.length || busy || unavailable} onClick={() => void save()}>
          {busy ? "Working…" : rows.length ? "Import " + rows.length + (rows.length === 1 ? " transaction" : " transactions") : "Import"}
        </Button>
      </div>
    </div>
  </Modal>;
}
