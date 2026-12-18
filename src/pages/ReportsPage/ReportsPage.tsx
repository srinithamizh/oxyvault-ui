import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FiInfo, FiCalendar, FiArrowDownLeft, FiArrowUpRight, FiChevronLeft, FiChevronRight, FiFilter, FiEdit2, FiEye, FiPlus, FiRefreshCw, FiTrash2 } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import DateTimePicker from "@/components/DateTimePicker/DateTimePicker";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import IconButton from "@/components/IconButton/IconButton";
import Modal from "@/components/Modal/Modal";
import PageHeader from "@/components/PageHeader/PageHeader";
import SegmentedControl from "@/components/SegmentedControl/SegmentedControl";
import TextField from "@/components/TextField/TextField";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { useSources } from "@/hooks/useSources/useSources";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { queryKeys } from "@/data/queryClient";
import {
  createTransaction,
  deleteTransaction,
  getTransactions,
  updateTransaction,
  type Transaction,
  type TransactionInput,
} from "@/services/transactionsService/transactionsService";
import type { CategoryType } from "@/types/transactionOptions";

import { Link } from "react-router";
import { currentMonth, dayBoundary } from "./reportDates";
import ReportFilters, { type Filters } from "./ReportFilters";

const PAGE_SIZE = 25;

interface TransactionDraft {
  description: string;
  createdAt: string;
  amount: string;
  type: CategoryType;
  sourceId: string;
  paymentId: string;
  categoryId: string;
  additionalInfo: string;
}

function localDateTimeValue(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function emptyDraft(): TransactionDraft {
  return {
    description: "",
    createdAt: localDateTimeValue(new Date()),
    amount: "",
    type: "expense",
    sourceId: "",
    paymentId: "",
    categoryId: "",
    additionalInfo: "",
  };
}

function formatAmountField(value: string): string {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return value;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : value;
}

export default function ReportsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { sources, allSources } = useSources();
  const { methods } = usePaymentMethods();
  const { categories } = useTransactionCategories();
  const [openNotes, setOpenNotes] = useState(() => new Set<string>());
  const [pageNumber, setPageNumber] = useState(0);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [deletingTransaction, setDeletingTransaction] = useState<Transaction | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [applied, setFilters] = useState<Filters>(() => currentMonth());
  const filters = {
    ...applied,
    from: applied.from ? dayBoundary(applied.from, false) : undefined,
    to: applied.to ? dayBoundary(applied.to, true) : undefined,
  };
  const [filtersOpen, setFiltersOpen] = useState(false);
  const count = [filters.type, filters.categoryId, filters.sourceId, filters.paymentId, filters.from || filters.to].filter(Boolean).length;
  const queryKey = ["transactions", user?.id, pageNumber, PAGE_SIZE, filters] as const;
  const sourcesQueryKey = queryKeys.sources(user?.id ?? "anonymous");
  const invalidateTransactionData = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["transactions"] }),
    queryClient.invalidateQueries({ queryKey: sourcesQueryKey }),
  ]);
  const transactionsQuery = useQuery({
    queryKey,
    queryFn: () => getTransactions({ page: pageNumber, size: PAGE_SIZE, ...filters }),
    staleTime: Infinity,
    meta: { requiresAuth: true },
  });
  const createMutation = useMutation({
    mutationFn: createTransaction,
    onSuccess: invalidateTransactionData,
    meta: { requiresAuth: true },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: TransactionInput }) => updateTransaction(id, input),
    onSuccess: invalidateTransactionData,
    meta: { requiresAuth: true },
  });
  const deleteMutation = useMutation({
    mutationFn: deleteTransaction,
    onSuccess: invalidateTransactionData,
    meta: { requiresAuth: true },
  });

  const report = transactionsQuery.data;
  const page = report?.page;
  const formatDay = (value: string) => new Date(value).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
  const range = (start: string, end: string) => {
    const from = formatDay(start);
    const to = formatDay(end);
    return from === to ? from : from + " – " + to;
  };
  function reportPeriod() {
    if (filters.from && filters.to) return range(filters.from, filters.to);
    if (filters.from) return t("reports.fromDate", { date: formatDay(filters.from) });
    if (filters.to) return t("reports.throughDate", { date: formatDay(filters.to) });
    const dates = report?.firstTransactionAt && report.lastTransactionAt
      ? " · " + range(report.firstTransactionAt, report.lastTransactionAt) : "";
    return t("reports.allDates") + dates;
  }
  const rows = transactionsQuery.data?.content ?? [];
  const filteredCategories = categories.filter((category) => category.type === draft.type);
  const selectedSource = sources.find((source) => source.id === draft.sourceId);
  const cash = selectedSource?.type === "cash";
  const paymentId = cash ? methods.find(m => m.name.trim().toLowerCase() === "cash")?.id : draft.paymentId;
  const transactionAmount = Number(draft.amount);
  const exceedsSourceBalance =
    draft.type === "expense" &&
    selectedSource !== undefined &&
    Number.isFinite(transactionAmount) &&
    transactionAmount > selectedSource.balance;

  const setField = <K extends keyof TransactionDraft>(field: K, value: TransactionDraft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setFormError(null);
  };

  const handleTypeChange = (type: CategoryType) => {
    setDraft((current) => ({ ...current, type, categoryId: "" }));
    setFormError(null);
  };

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const amount = Number(draft.amount);
    if (!draft.description.trim() || !/^\d+(?:\.\d{1,2})?$/.test(draft.amount) ||
      !Number.isFinite(amount) || amount <= 0 || !draft.createdAt ||
      !selectedSource || (!cash && !paymentId) || !draft.categoryId) {
      setFormError(t("reports.form.validation"));
      return;
    }
    if (draft.type === "expense" && selectedSource && amount > selectedSource.balance) {
      setFormError(t("reports.form.amountExceedsBalance"));
      return;
    }

    const input: TransactionInput = {
      description: draft.description.trim(),
      amount,
      sourceId: draft.sourceId,
      paymentId,
      categoryId: draft.categoryId,
      currency: "INR",
      createdAt: new Date(draft.createdAt).toISOString(),
      ...(draft.additionalInfo.trim()
        ? { additionalInfo: draft.additionalInfo.trim() }
        : {}),
    };

    try {
      if (editingTransaction) {
        await updateMutation.mutateAsync({ id: editingTransaction.id, input });
      } else {
        await createMutation.mutateAsync(input);
      }
      if (cash && !paymentId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.paymentMethods(user?.id ?? "anonymous") });
      }
      setDraft(emptyDraft());
      setIsAddOpen(false);
      setEditingTransaction(null);
      setPageNumber(0);
    } catch (cause) {
      setFormError(t("reports.form.saveError"));
      console.error(
        `Could not ${editingTransaction ? "update" : "create"} transaction.`,
        cause instanceof Error ? cause.message : "Unexpected error",
      );
    }
  };

  const openEdit = (transaction: Transaction) => {
    const categoryType = categories.find((category) => category.id === transaction.categoryId)?.type ?? "expense";
    setDraft({
      description: transaction.description,
      createdAt: localDateTimeValue(new Date(transaction.createdAt)),
      amount: transaction.amount.toFixed(2),
      type: categoryType,
      sourceId: transaction.sourceId,
      paymentId: transaction.paymentId,
      categoryId: transaction.categoryId,
      additionalInfo: transaction.additionalInfo ?? "",
    });
    setFormError(null);
    setEditingTransaction(transaction);
    setIsAddOpen(true);
  };

  const closeForm = () => {
    setIsAddOpen(false);
    setEditingTransaction(null);
  };

  const handleDelete = async () => {
    if (!deletingTransaction) return;
    try {
      await deleteMutation.mutateAsync(deletingTransaction.id);
      setDeletingTransaction(null);
      setDeleteError(null);
    } catch (cause) {
      setDeleteError(t("reports.deleteError"));
      console.error("Could not delete transaction.", cause instanceof Error ? cause.message : "Unexpected error");
    }
  };

  const transactionLabel = (id: string, items: { id: string; name: string }[]) =>
    items.find((item) => item.id === id)?.name ?? t("reports.unknownItem");

  const currency = (amount: number, code: string) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency: code }).format(amount);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title={t("nav.reports")}
          subtitle={t("reports.subtitle")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" icon={FiFilter} aria-label={t("reports.filters.title")} aria-expanded={filtersOpen} aria-controls="report-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}>
            {t("reports.filters.title")}
            {count > 0 && <span className="ml-2 rounded-full bg-accent-soft px-2 text-accent-dark">{count}</span>}
          </Button>
          <Button icon={FiPlus} onClick={() => {
            setDraft(emptyDraft());
            setFormError(null);
            setEditingTransaction(null);
            setIsAddOpen(true);
          }}>
            {t("reports.add")}
          </Button>
        </div>
      </div>

      <div className="min-w-0 space-y-4">
        <div hidden={!filtersOpen} className="rounded-2xl border border-border bg-surface">
          <ReportFilters initial={applied} onApply={next => { setFilters(next); setPageNumber(0); }} />
        </div>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted" aria-live="polite">
          <FiCalendar className="text-accent" aria-hidden="true" />
          {t("reports.period")}
          <span className="font-semibold text-fg">{reportPeriod()}</span>
        </p>
        {transactionsQuery.isError ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <p role="alert" className="text-sm text-danger">{t("reports.loadError")}</p>
            <Button variant="secondary" icon={FiRefreshCw} onClick={() => void transactionsQuery.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : (
          <>
            {report && (
              <dl aria-live="polite" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(["totalIncome", "totalExpense"] as const).map(key => {
                  const income = key === "totalIncome";
                  const Icon = income ? FiArrowDownLeft : FiArrowUpRight;
                  return (
                    <div key={key} className="grid grid-cols-[auto_1fr] items-center gap-x-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
                      <dt className="contents">
                        <span className={"row-span-2 rounded-xl p-3 " + (income ? "bg-success-soft text-success-text" : "bg-danger-soft text-danger")}>
                          <Icon size={21} aria-hidden="true" />
                        </span>
                        <span className="text-xs font-semibold text-muted">{t(income ? "reports.totalIncome" : "reports.totalExpense")}</span>
                      </dt>
                      <dd className={"text-xl font-bold tabular-nums [overflow-wrap:anywhere] " + (income ? "text-success-text" : "text-danger")}>
                        {currency(report[key], "INR")}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
            {rows.length > 0 && (
              <p className="text-sm text-muted" aria-live="polite">
                {t("reports.pagePeriod", { dates: range(rows[rows.length - 1].createdAt, rows[0].createdAt) })}
              </p>
            )}
            {transactionsQuery.isFetching && rows.length === 0 ? (
              <p role="status" className="py-10 text-center text-muted">{t("common.loading")}</p>
            ) : rows.length === 0 ? (
              <Card className="text-center text-muted">{t("reports.empty")}</Card>
            ) : (
              <ul className="grid grid-cols-1 gap-3">
                {rows.map((transaction) => {
                  const notes = transaction.additionalInfo?.trim();
                  const hasDetails = Boolean(notes || transaction.loanInterest);
                  const notesId = "notes-" + transaction.id;
                  const expanded = openNotes.has(transaction.id);
                  const account = allSources.find(item => item.id === transaction.sourceId);
                  const linkedLoan = transaction.loanId || account?.type === "loan";
                  const category = categories.find(item => item.id === transaction.categoryId);
                  const income = category?.type === "income";
                  const tone = !category ? "text-muted" : income ? "text-success-text" : "text-danger";
                  return (
                    <li key={transaction.id} className="min-w-0">
                      <Card aria-label={transaction.description} className="flex flex-col gap-3 text-sm [overflow-wrap:anywhere] lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,1fr)_5rem] lg:items-center">
                        <div className="flex flex-wrap items-start gap-3 lg:contents">
                          <div className="min-w-32 flex-1 lg:min-w-0">
                            <div className="flex items-center gap-1">
                              <h3 className="min-w-0 font-semibold">{transaction.description}</h3>
                              {hasDetails && (
                                <IconButton
                                  icon={FiInfo}
                                  size={16}
                                  className="shrink-0 aria-expanded:bg-accent-soft aria-expanded:text-accent-dark"
                                  label={t("reports.notesFor", { description: transaction.description })}
                                  aria-controls={notesId}
                                  aria-expanded={expanded}
                                  onClick={() => setOpenNotes(current => {
                                    const next = new Set(current);
                                    if (next.has(transaction.id)) next.delete(transaction.id);
                                    else next.add(transaction.id);
                                    return next;
                                  })}
                                />
                              )}
                            </div>
                            <time className="text-xs text-muted" dateTime={transaction.createdAt}>
                              {new Date(transaction.createdAt).toLocaleString()}
                            </time>
                          </div>
                          <strong className={"flex max-w-full items-center gap-1 text-lg tabular-nums lg:col-start-4 lg:row-start-1 lg:justify-end " + tone}>
                            {category && <span className="sr-only">{t(income ? "transactionOptions.kinds.income" : "transactionOptions.kinds.expense")}</span>}
                            <span className="min-w-0">{currency(transaction.amount, transaction.currency)}</span>
                            {category && (income ? <FiArrowDownLeft className="shrink-0" aria-hidden="true" /> : <FiArrowUpRight className="shrink-0" aria-hidden="true" />)}
                          </strong>
                        </div>
                        <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 lg:border-0 lg:pt-0">
                          <div>
                            <dt className="text-xs text-muted">{t("reports.columns.source")}</dt>
                            <dd>{transactionLabel(transaction.sourceId, allSources)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted">{t("reports.columns.payment")}</dt>
                            <dd>{transactionLabel(transaction.paymentId, methods)}</dd>
                          </div>
                        </dl>
                        <div className="flex items-center justify-between gap-2 lg:contents">
                          <dl>
                            <dt className="text-xs text-muted">{t("reports.columns.category")}</dt>
                            <dd>{transactionLabel(transaction.categoryId, categories)}</dd>
                          </dl>
                          {linkedLoan ? (
                            <Link
                              className="ml-auto grid size-9 place-items-center rounded-[9px] text-muted hover:bg-surface-2 hover:text-fg"
                              to={(transaction.investmentKind ? "/investments?loan=" : "/credits-debits?loan=") + encodeURIComponent(transaction.loanId ?? transaction.sourceId)}
                              title={t("reports.details")}
                              aria-label={t("reports.viewDetails", { description: transaction.description })}
                            >
                              <FiEye size={18} aria-hidden="true" />
                            </Link>
                          ) : <div className="flex justify-end">
                            <IconButton
                              icon={FiEdit2}
                              label={t("reports.edit", { description: transaction.description })}
                              onClick={() => openEdit(transaction)}
                            />
                            <IconButton
                              icon={FiTrash2}
                              label={t("reports.delete", { description: transaction.description })}
                              className="hover:text-danger"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingTransaction(transaction);
                              }}
                            />
                          </div>}
                        </div>
                        {hasDetails && (
                          <div id={notesId} hidden={!expanded} className="border-t border-border pt-3 lg:col-span-full">
                            <p className="mb-1 text-xs font-semibold text-muted">{t("reports.notes")}</p>
                            {transaction.loanInterest != null && transaction.loanInterest < 0 && (
                              <p className="text-xs text-danger">Shortfall {currency(-transaction.loanInterest, transaction.currency)}</p>
                            )}
                            {transaction.loanInterest != null && transaction.loanInterest > 0 && (
                              <p className="text-xs text-muted">Includes {currency(transaction.loanInterest, transaction.currency)} {transaction.investmentKind && ["SIP", "MF", "CHIT"].includes(transaction.investmentKind) ? "gain" : "interest"}</p>
                            )}
                            {notes && <p className="whitespace-pre-wrap">{notes}</p>}
                          </div>
                        )}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 py-2">
              <p className="text-xs text-muted">
                {page && page.totalElements > 0
                  ? t("reports.paginationSummary", {
                      from: page.number * page.size + 1,
                      to: page.number * page.size + rows.length,
                      total: page.totalElements,
                    })
                  : t("reports.paginationEmpty")}
              </p>
              <div className="flex flex-wrap items-center gap-2 max-sm:gap-1">
                <Button
                  variant="secondary"
                  className="max-sm:px-2"
                  icon={FiChevronLeft}
                  disabled={transactionsQuery.isFetching || !page || page.number === 0}
                  onClick={() => setPageNumber((current) => Math.max(0, current - 1))}
                >
                  {t("reports.previous")}
                </Button>
                <span className="min-w-20 text-center text-xs text-muted">
                  {page ? t("reports.page", { current: page.number + 1, total: Math.max(page.totalPages, 1) }) : ""}
                </span>
                <Button
                  variant="secondary"
                  className="max-sm:px-2"
                  icon={FiChevronRight}
                  disabled={transactionsQuery.isFetching || !page || page.number >= page.totalPages - 1}
                  onClick={() => setPageNumber((current) => current + 1)}
                >
                  {t("reports.next")}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {isAddOpen && (
        <Modal
          title={t(editingTransaction ? "reports.form.editTitle" : "reports.form.title")}
          description={t("reports.form.description")}
          onClose={closeForm}
        >
          <form noValidate onSubmit={handleAdd} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 max-[520px]:grid-cols-1">
              <DateTimePicker
                label={t("reports.form.dateLabel")}
                value={draft.createdAt}
                required
                onChange={(value) => setField("createdAt", value)}
              />
              <SegmentedControl
                label={t("reports.form.typeLabel")}
                name="transaction-type"
                value={draft.type}
                onChange={handleTypeChange}
                options={[
                  { value: "expense", tone: "expense", label: t("transactionOptions.kinds.expense") },
                  { value: "income", tone: "income", label: t("transactionOptions.kinds.income") },
                ]}
              />
            </div>
            <TextField
              label={t("reports.form.descriptionLabel")}
              value={draft.description}
              required
              autoFocus
              onChange={(event) => setField("description", event.target.value)}
            />
            <div className="grid grid-cols-2 items-start gap-3 max-[520px]:grid-cols-1">
              <div className="flex flex-col gap-2">
                <DropdownSelect
                  label={t("reports.form.sourceLabel")}
                  value={draft.sourceId}
                  placeholder={t("reports.form.chooseSource")}
                  options={sources.map((source) => ({ value: source.id, label: source.name }))}
                  required
                  onChange={(value) => setField("sourceId", value)}
                />
                {selectedSource && (
                  <p className="text-xs text-muted" role="status">
                    {t("reports.form.sourceBalance", {
                      amount: new Intl.NumberFormat(undefined, { style: "currency", currency: "INR" }).format(selectedSource.balance),
                    })}
                  </p>
                )}
              </div>
              <TextField
                label={t("reports.form.amountLabel")}
                type="text"
                inputMode="decimal"
                value={draft.amount}
                placeholder="0.00"
                required
                error={exceedsSourceBalance ? t("reports.form.amountExceedsBalance") : undefined}
                onChange={(event) => setField("amount", event.target.value)}
                onBlur={(event) => setField("amount", formatAmountField(event.target.value))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 max-[520px]:grid-cols-1">
              {cash ? <TextField label={t("reports.form.paymentLabel")} value="Cash" readOnly /> : <DropdownSelect
                label={t("reports.form.paymentLabel")}
                value={draft.paymentId}
                placeholder={t("reports.form.choosePayment")}
                options={methods.map((method) => ({ value: method.id, label: method.name }))}
                required
                onChange={(value) => setField("paymentId", value)}
              />}
              <DropdownSelect
                label={t("reports.form.categoryLabel")}
                value={draft.categoryId}
                placeholder={t("reports.form.chooseCategory")}
                options={filteredCategories.map((category) => ({ value: category.id, label: category.name }))}
                required
                onChange={(value) => setField("categoryId", value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="transaction-additional-info" className="text-xs font-semibold text-muted">
                {t("reports.form.additionalInfoLabel")}
              </label>
              <textarea
                id="transaction-additional-info"
                value={draft.additionalInfo}
                rows={3}
                onChange={(event) => setField("additionalInfo", event.target.value)}
                className="w-full resize-y rounded-[9px] border border-border bg-surface px-3 py-3 text-sm text-fg outline-none transition-colors placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>
            {formError && <p role="alert" className="text-[11px] text-danger">{formError}</p>}
            <div className="mt-1 flex justify-end gap-2 border-t border-border pt-[15px]">
              <Button variant="secondary" onClick={closeForm} disabled={createMutation.isPending || updateMutation.isPending}>
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
                icon={createMutation.isPending || updateMutation.isPending ? FiRefreshCw : undefined}
              >
                {t(createMutation.isPending || updateMutation.isPending
                  ? "common.loading"
                  : editingTransaction ? "reports.form.saveChanges" : "reports.form.submit")}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {deletingTransaction && (
        <Modal
          title={t("reports.deleteTitle")}
          description={t("reports.deleteDescription")}
          onClose={() => setDeletingTransaction(null)}
        >
          <p className="font-semibold text-fg">{deletingTransaction.description}</p>
          {deleteError && <p role="alert" className="mt-3 text-[11px] text-danger">{deleteError}</p>}
          <div className="mt-5 flex justify-end gap-2 border-t border-border pt-[15px]">
            <Button
              variant="secondary"
              disabled={deleteMutation.isPending}
              onClick={() => setDeletingTransaction(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button variant="danger" disabled={deleteMutation.isPending} onClick={() => void handleDelete()}>
              {t(deleteMutation.isPending ? "common.loading" : "reports.deleteConfirm")}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
