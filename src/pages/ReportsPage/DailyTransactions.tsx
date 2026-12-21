import ReportTag from "@/components/ReportTag/ReportTag";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FiArrowDownLeft, FiArrowUpRight, FiEdit2, FiEye, FiInfo, FiTrash2 } from "react-icons/fi";
import { Link } from "react-router";
import IconButton from "@/components/IconButton/IconButton";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { useSources } from "@/hooks/useSources/useSources";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import type { DailyTotals, Transaction } from "@/services/transactionsService/transactionsService";
import { localDay } from "./reportDates";
import "./DailyTransactions.css";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

function DayHeader({ day, totals }: { day: string; totals: DailyTotals }) {
  const { t } = useTranslation();
  const date = new Date(day + "T12:00:00");
  const label = (format: "short" | "long") => {
    const weekday = date.toLocaleDateString("en-GB", { weekday: format });
    const month = date.toLocaleDateString("en-GB", { month: format });
    const year = String(date.getFullYear());
    return weekday + " - " + date.getDate() + " " + month + " " + (format === "short" ? year.slice(-2) : year);
  };
  return <div className="report-day sticky z-[5] grid items-center gap-x-2 bg-page px-1 py-2.5 font-bold">
    <h3 className="text-[1em]">
      <time dateTime={day}>
        <span className="max-[800px]:hidden">{label("long")}</span>
        <span className="hidden max-[800px]:inline">{label("short")}</span>
      </time>
    </h3>
    <div className="report-day-values flex items-center justify-end gap-2 tabular-nums">
      <span className={"inline-flex items-center gap-0.5 " + (totals.income ? "report-income" : "font-medium text-muted")}>
        <span className="sr-only">{t("transactionOptions.kinds.income")} </span>{money.format(totals.income)}<FiArrowDownLeft aria-hidden />
      </span>
      <span aria-hidden className="font-normal text-muted">|</span>
      <span className={"inline-flex items-center gap-0.5 " + (totals.expense ? "report-expense" : "font-medium text-muted")}>
        <span className="sr-only">{t("transactionOptions.kinds.expense")} </span>{money.format(totals.expense)}<FiArrowUpRight aria-hidden />
      </span>
    </div>
  </div>;
}

interface Props {
  rows: Transaction[];
  totals?: Record<string, DailyTotals>;
  onEdit: (entry: Transaction) => void;
  onDelete: (entry: Transaction) => void;
}

export default function DailyTransactions({ rows, totals, onEdit, onDelete }: Props) {
  const { t } = useTranslation();
  const { allSources } = useSources();
  const { methods } = usePaymentMethods();
  const { categories } = useTransactionCategories();
  const [expanded, setExpanded] = useState(new Set<string>());
  const groups = new Map<string, Transaction[]>();
  for (const row of rows) {
    const day = localDay(row.createdAt);
    const list = groups.get(day);
    if (list) list.push(row);
    else groups.set(day, [row]);
  }

  // Older responses may omit daily totals. Complete days can be summed in paise.
  function sumDay(items: Transaction[]) {
    let income = 0;
    let expense = 0;
    for (const row of items) {
      const type = categories.find(c => c.id === row.categoryId)?.type;
      if (type === "income") income += Math.round(row.amount * 100);
      if (type === "expense") expense += Math.round(row.amount * 100);
    }
    return { income: income / 100, expense: expense / 100 };
  }

  function toggle(id: string) {
    setExpanded(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return <div className="min-w-0">
    <h2 className="mb-2 text-xl">Transactions</h2>
    {Array.from(groups, ([day, items]) => <section key={day} data-day={day} aria-label={"Transactions on " + day}>
      <DayHeader day={day} totals={totals?.[day] ?? sumDay(items)} />
      <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {items.map(row => {
          const source = allSources.find(s => s.id === row.sourceId);
          const method = methods.find(m => m.id === row.paymentId);
          const category = categories.find(c => c.id === row.categoryId);
          const cash = source?.type === "cash" && method?.name.trim().toLowerCase() === "cash";
          const loan = row.loanId || source?.type === "loan";
          const income = category?.type === "income";
          const notes = row.additionalInfo?.trim();
          const details = Boolean(notes || row.loanInterest);
          const open = expanded.has(row.id);
          const notesId = "notes-" + row.id;
          const actionsId = "actions-" + row.id;
          const unknown = t("reports.unknownItem");
          return <li key={row.id}>
            <section aria-label={row.description} className="report-entry" data-open={open}>
              <button className="report-toggle sm:hidden" aria-label={"Actions for " + row.description}
                aria-expanded={open} aria-controls={actionsId} onClick={() => toggle(row.id)} />
              <div className="report-title flex min-w-0 items-center gap-1">
                <h4 className="font-display text-base font-bold">{row.description}</h4>
                {details && <IconButton icon={FiInfo} size={16} className="shrink-0 max-sm:hidden"
                  label={t("reports.notesFor", { description: row.description })} aria-controls={notesId}
                  aria-expanded={open} onClick={() => toggle(row.id)} />}
              </div>
              <ReportTag className="report-tag" name={category?.name ?? unknown} />
              <div className="report-meta text-xs text-muted">
                <span>{source?.name ?? unknown}</span>
                {!cash && <><span> · </span><span>{method?.name ?? unknown}</span></>}
                <span> · </span><time dateTime={row.createdAt}>{time.format(new Date(row.createdAt))}</time>
              </div>
              <strong className={"report-amount flex items-center justify-end gap-1 text-lg tabular-nums " +
                (!category ? "text-muted" : income ? "report-income" : "report-expense")}>
                {category && <span className="sr-only">{t(income ? "transactionOptions.kinds.income" : "transactionOptions.kinds.expense")}</span>}
                <span className="min-w-0">{money.format(row.amount)}</span>
                {category && (income ? <FiArrowDownLeft className="shrink-0" aria-hidden /> : <FiArrowUpRight className="shrink-0" aria-hidden />)}
              </strong>
              <div id={actionsId} className="report-actions flex items-center justify-end gap-2">
                {loan ? <Link className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2"
                  to={(row.investmentKind ? "/investments?loan=" : "/credits-debits?loan=") + encodeURIComponent(row.loanId ?? row.sourceId)}
                  title={t("reports.details")} aria-label={t("reports.viewDetails", { description: row.description })}>
                  <FiEye size={18} aria-hidden />
                </Link> : <>
                  <IconButton icon={FiEdit2} label={t("reports.edit", { description: row.description })} onClick={() => onEdit(row)} />
                  <IconButton icon={FiTrash2} label={t("reports.delete", { description: row.description })}
                    className="hover:text-danger" onClick={() => onDelete(row)} />
                </>}
              </div>
              {details && <div id={notesId} hidden={!open} className="col-span-full border-t border-border pt-3 text-sm">
                <p className="mb-1 text-xs font-semibold text-muted">{t("reports.notes")}</p>
                {row.loanInterest != null && row.loanInterest < 0 && <p className="text-xs text-danger">Shortfall {money.format(-row.loanInterest)}</p>}
                {row.loanInterest != null && row.loanInterest > 0 && <p className="text-xs text-muted">
                  Includes {money.format(row.loanInterest)} {row.investmentKind && ["SIP", "MF", "CHIT"].includes(row.investmentKind) ? "gain" : "interest"}
                </p>}
                {notes && <p className="whitespace-pre-wrap">{notes}</p>}
              </div>}
            </section>
          </li>;
        })}
      </ul>
    </section>)}
  </div>;
}
