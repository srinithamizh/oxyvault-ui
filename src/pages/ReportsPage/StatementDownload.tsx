import { localDay } from "./reportDates";
import { useEffect, useRef, useState } from "react";
import { FiDownload, FiFileText, FiGrid, FiArchive } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import { getSession } from "@/services/sessionState/sessionState";
import type { Filters } from "./ReportFilters";
import { importFiles, loadStatement, statementCsv, StatementError } from "./statement";

export default function StatementDownload({ filters, period, count }: {
  filters: Filters; period: string; count: number;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function close() {
    active.current?.abort();
    active.current = null;
    setOpen(false);
    setBusy(false);
    setError("");
  }

  async function download(format: "csv" | "pdf" | "zip") {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const session = getSession();
    setBusy(true);
    setError("");
    try {
      const rows = await loadStatement(filters, controller.signal);
      controller.signal.throwIfAborted();
      const generated = new Date();
      const blob = format === "pdf"
        ? await (await import("./statementPdf")).statementPdf(rows, filters, generated)
        : format === "zip" ? await importFiles(rows)
        : new Blob([statementCsv(rows)], { type: "text/csv;charset=utf-8" });
      if (controller.signal.aborted || session !== getSession()) return;
      const start = localDay(filters.from ?? rows[0].date);
      const end = localDay(filters.to ?? rows[rows.length - 1].date);
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      try {
        link.href = url;
        link.download = "OxyVault_" + start + "_to_" + end + "." + format;
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      close();
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof StatementError ? cause.message :
        "Could not download the statement. Please try again.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return <>
    <Button mobileIconOnly icon={FiDownload} variant="secondary" disabled={!count} onClick={() => setOpen(true)}>Download</Button>
    {open && <Modal title="Download statement" onClose={close}>
      <div className="space-y-4 text-sm">
        <div className="rounded-xl bg-surface-2 p-3">
          <strong>{period}</strong>
          <p className="mt-1 text-xs text-muted">{count} {count === 1 ? "transaction" : "transactions"} across all pages · Applied filters only</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button disabled={busy} icon={FiFileText} onClick={() => void download("pdf")}>Download PDF</Button>
          <Button disabled={busy} variant="secondary" icon={FiGrid} onClick={() => void download("csv")}>Download CSV</Button>
        </div>
        <p className="text-xs text-muted">The PDF includes totals and a dated statement. The CSV uses the import template and includes transaction dates without times. Transfers appear as debits and credits and are skipped on import.</p>
        {count > 100 && <Button variant="secondary" icon={FiArchive} disabled={busy}
          onClick={() => void download("zip")}>CSV files for import (100 rows each)</Button>}
        {busy && <p role="status">Preparing your statement…</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="modal-actions"><Button variant="ghost" onClick={close}>Cancel</Button></div>
      </div>
    </Modal>}
  </>;
}
