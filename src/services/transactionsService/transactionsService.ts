import { dayBoundary, localDay } from "@/pages/ReportsPage/reportDates";
import { apiRequest } from "@/services/apiClient/apiClient";

export interface Transaction {
  transfer?: { id: string; direction: "TRANSFER_IN" | "TRANSFER_OUT"; account: string };
  loanId?: string;
  investmentKind?: string;
  loanInterest?: number;
  id: string;
  description: string;
  amount: number;
  sourceId: string;
  paymentId: string;
  categoryId: string;
  currency: string;
  additionalInfo?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionInput {
  description: string;
  amount: number;
  sourceId: string;
  paymentId?: string;
  categoryId: string;
  currency: string;
  additionalInfo?: string;
  createdAt: string;
}

export interface TransactionFilters {
  page: number;
  size: number;
  type?: "INCOME" | "EXPENSE";
  sourceId?: string;
  paymentId?: string;
  categoryId?: string;
  from?: string;
  to?: string;
}

export interface DailyTotals {
  income: number;
  expense: number;
}

export interface TransactionPage {
  dailyTotals?: Record<string, DailyTotals>;
  firstTransactionAt?: string;
  lastTransactionAt?: string;
  totalIncome: number;
  totalExpense: number;
  content: Transaction[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function parseTransaction(value: unknown): Transaction {
  const move = isRecord(value) ? value.transfer : undefined;
  let transfer: Transaction["transfer"];
  if (isRecord(move) && typeof move.id === "string" && typeof move.account === "string" &&
      (move.direction === "TRANSFER_IN" || move.direction === "TRANSFER_OUT")) {
    transfer = { id: move.id, account: move.account, direction: move.direction };
  }
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.description !== "string" ||
    typeof value.amount !== "number" ||
    !Number.isFinite(value.amount) ||
    typeof value.sourceId !== "string" ||
    (!transfer && typeof value.paymentId !== "string") ||
    (!transfer && typeof value.categoryId !== "string") ||
    typeof value.currency !== "string" ||
    typeof value.createdAt !== "string" ||
    typeof value.updatedAt !== "string" ||
    (value.additionalInfo != null && typeof value.additionalInfo !== "string")
  ) {
    throw new Error("A transaction in the /transactions response is missing a required field.");
  }

  return {
    ...(transfer && { transfer }),
    id: value.id,
    description: value.description,
    amount: value.amount,
    sourceId: value.sourceId,
    ...(typeof value.investmentKind === "string" ? { investmentKind: value.investmentKind } : {}),
    ...(typeof value.loanId === "string" ? { loanId: value.loanId } : {}),
    ...(typeof value.loanInterest === "number" ? { loanInterest: value.loanInterest } : {}),
    paymentId: typeof value.paymentId === "string" ? value.paymentId : "",
    categoryId: typeof value.categoryId === "string" ? value.categoryId : "",
    currency: value.currency,
    additionalInfo: value.additionalInfo as string | null | undefined,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export async function getTransactions(filters: TransactionFilters): Promise<TransactionPage> {
  const query: Record<string, string> = {
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    page: String(filters.page),
    size: String(filters.size),
  };
  for (const field of ["sourceId", "paymentId", "categoryId", "type", "from", "to"] as const) {
    const value = filters[field];
    if (value) query[field] = value;
  }

  const response = await apiRequest<unknown>("/transactions", { query, auth: true });
  if (!isRecord(response) || !Array.isArray(response.content) || !isRecord(response.page)) {
    throw new Error("Unexpected response from /transactions: expected content and page metadata.");
  }

  const { size, number, totalElements, totalPages } = response.page;
  if (
    !isNonnegativeInteger(size) ||
    !isNonnegativeInteger(number) ||
    !isNonnegativeInteger(totalElements) ||
    !isNonnegativeInteger(totalPages) ||
    size === 0
  ) {
    throw new Error("Unexpected pagination metadata from /transactions.");
  }

  const { totalIncome, totalExpense } = response;
  if (typeof totalIncome !== "number" || !Number.isFinite(totalIncome) ||
      typeof totalExpense !== "number" || !Number.isFinite(totalExpense)) {
    throw new Error("Unexpected report totals from /transactions.");
  }

  const dailyTotals: Record<string, DailyTotals> = {};
  if (isRecord(response.dailyTotals)) {
    for (const [day, amounts] of Object.entries(response.dailyTotals)) {
      if (!isRecord(amounts) || typeof amounts.income !== "number" || typeof amounts.expense !== "number") {
        throw new Error("Invalid daily totals.");
      }
      dailyTotals[day] = { income: amounts.income, expense: amounts.expense };
    }
  }

  const content = response.content.map(parseTransaction);
  // A page boundary can cut through a day. Fetch only missing boundary aggregates
  // using the same filters and local calendar as the original report.
  const edges = new Set<string>();
  if (content.length && number > 0) edges.add(localDay(content[0].createdAt));
  if (content.length && number + 1 < totalPages) edges.add(localDay(content[content.length - 1].createdAt));
  await Promise.all([...edges].filter(day => !dailyTotals[day]).map(async day => {
    const from = query.from && localDay(query.from) === day ? query.from : dayBoundary(day, false);
    const to = query.to && localDay(query.to) === day ? query.to : dayBoundary(day, true);
    const result = await apiRequest<TransactionPage>("/transactions", {
      query: { ...query, page: "0", size: "1", from, to }, auth: true,
    });
    if (!Number.isFinite(result.totalIncome) || !Number.isFinite(result.totalExpense)) {
      throw new Error("Invalid daily totals.");
    }
    dailyTotals[day] = { income: result.totalIncome, expense: result.totalExpense };
  }));

  return {
    dailyTotals,
    firstTransactionAt: typeof response.firstTransactionAt === "string" ? response.firstTransactionAt : undefined,
    lastTransactionAt: typeof response.lastTransactionAt === "string" ? response.lastTransactionAt : undefined,
    totalIncome,
    totalExpense,
    content,
    page: { size, number, totalElements, totalPages },
  };
}

export async function createTransaction(input: TransactionInput): Promise<Transaction> {
  const response = await apiRequest<unknown>("/transactions", {
    method: "POST",
    body: input,
    auth: true,
  });
  return parseTransaction(response);
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<Transaction> {
  const response = await apiRequest<unknown>(`/transactions/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: input,
    auth: true,
  });
  return parseTransaction(response);
}

export async function deleteTransaction(id: string): Promise<void> {
  await apiRequest<void>(`/transactions/${encodeURIComponent(id)}`, {
    method: "DELETE",
    auth: true,
  });
}
