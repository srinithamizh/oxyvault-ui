import { apiRequest } from "@/services/apiClient/apiClient";

export type Direction = "CREDIT" | "DEBIT";
export interface Installment {
  sequenceNumber: number;
  dueDate: string;
  interest: number;
  principal: number;
  paidOn?: string;
}
export const investmentTypes = {
  RD: "RD", FD: "FD", CHIT: "Savings Scheme", MF: "MF", SIP: "SIP",
} as const;
export type InvestmentKind = keyof typeof investmentTypes;
export type DebitKind = "DEBIT" | InvestmentKind;

export function usesReceipt(kind?: DebitKind) {
  return kind === "CHIT" || kind === "MF" || kind === "SIP";
}

export function getInvestments() {
  return apiRequest<Loan[]>("/investments");
}

export function postInvestment(body: object, loan?: Loan) {
  return apiRequest<Loan>(loan ? "/investments/" + loan.id + "/payments" : "/investments", { method: "POST", body });
}

export interface Loan {
  kind?: DebitKind;
  frequency?: string;
  maturityDate?: string;
  contributionCount?: number;
  firstContribution?: number;
  expectedInterest?: number;
  id: string;
  name: string;
  provider?: string;
  direction: Direction;
  principal: number;
  outstanding: number;
  annualRate?: number;
  emi?: number;
  startDate?: string;
  settledOn?: string;
  legacySourceId?: string;
  installments: Installment[];
  payments: { contributionNumber?: number; transactionId: string; paidOn: string; account: string; method: string; principal: number; interest: number }[];
}

export function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function displayDate(value: string) {
  return new Date(value + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function getLoans() {
  return apiRequest<Loan[]>("/loans");
}

export function postLoan(body: object, loan?: Loan) {
  return apiRequest<Loan>(loan ? "/loans/" + loan.id + "/payments" : "/loans", { method: "POST", body });
}

export function contributionDate(start: string, frequency: string, periods: number) {
  const d = new Date(start + "T12:00:00Z");
  if (frequency === "DAILY" || frequency === "WEEKLY") {
    d.setUTCDate(d.getUTCDate() + periods * (frequency === "DAILY" ? 1 : 7));
  } else {
    const day = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth() + periods * (frequency === "YEARLY" ? 12 : 1) + 1, 0);
    d.setUTCDate(Math.min(day, d.getUTCDate()));
  }
  return d.toISOString().slice(0, 10);
}
