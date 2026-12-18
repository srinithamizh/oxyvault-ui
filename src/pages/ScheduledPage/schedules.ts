import type { InvestmentKind } from "../LendingPage/loans";
import { apiRequest, ApiError } from "@/services/apiClient/apiClient";

export const actions = {
  EXPENSE: "Expense", INCOME: "Income", REPAYMENT: "EMI or Repayment",
  CONTRIBUTION: "Investment Contribution", PAYOUT: "Investment Payout",
};
export type Action = keyof typeof actions;
export type Schedule = {
  id: string;
  runId: string;
  automatic?: boolean;
  investmentKind?: InvestmentKind;
  nextRun: string;
  dueDate?: string;
  failure?: string;
  plan: {
    name: string; action: Action; frequency: string; everyN: number; weekdays: number;
    timeZone: string; sourceId: string; paymentId?: string; loanId?: string; amount?: number;
    categoryId?: string; startDate?: string; localTime?: string;
    interest?: number; endDate?: string;
  };
};
export type HistoryItem = {
  id: string; name: string; due: string; outcome: string; reason?: string; recorded: string;
};
export function notifications() {
  return apiRequest<{ failures: Schedule[]; latest?: string }>("/schedules/notifications");
}
export function overview() {
  return apiRequest<{ active: Schedule[]; history: HistoryItem[] }>("/schedules");
}
export function failureText(error: unknown) {
  const body = error instanceof ApiError ? error.body : null;
  return body && typeof body === "object" && "message" in body && typeof body.message === "string"
    ? body.message : "Unable to complete this action. Check your details and try again.";
}
export function stamp(instant: string, timeZone?: string) {
  return new Date(instant).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone });
}
export const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
