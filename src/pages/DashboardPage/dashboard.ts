import { apiRequest } from "@/services/apiClient/apiClient";

export interface Day {
  date: string;
  income: number;
  expense: number;
}

export interface Summary {
  income: number;
  expense: number;
  saved: number;
  savingsRate: number | null;
  previousThrough: string;
  goal?: { name: string; percent: number } | null;
  maturity?: { name: string; date: string } | null;
  previousIncome: number;
  previousExpense: number;
}

export interface Dashboard {
  summary?: Summary;
  days: Day[];
  categories: { id: string; name: string; amount: number }[];
  recent: {
    id: string;
    createdAt: string;
    description: string;
    amount: number;
    category: string;
    source: string;
    type: "INCOME" | "EXPENSE";
  }[];
}

export function getDashboard(timeZone: string, signal: AbortSignal) {
  return apiRequest<Dashboard>("/dashboard", { query: { timeZone }, signal });
}

// Calendar dates from the API have no offset. Use local noon to avoid midnight DST shifts.
export function localDay(day: Day) {
  return new Date(day.date + "T12:00:00");
}

export function currentWeek(days: Day[]) {
  const today = days.at(-1);
  if (!today) return [];
  const weekday = (localDay(today).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => days[days.length - 1 - weekday + i]);
}
