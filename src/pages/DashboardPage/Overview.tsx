import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import { FiArrowDownLeft, FiArrowUpRight, FiBarChart2, FiCalendar, FiClock, FiFlag, FiTrendingUp } from "react-icons/fi";
import { Link } from "react-router";
import Card from "@/components/Card/Card";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import type { Summary } from "./dashboard";
import { progress, type Budget } from "../Money/budget";

export interface Worth {
  total: number;
  investments: number;
  receivable: number;
  cards: number;
  borrowed: number;
}

const types = {
  PLAN: ["Expense plan", "/plans"],
  EMI: ["EMI", "/credits-debits"],
  INVESTMENT: ["Investment", "/investments"],
  REPAYMENT: ["Repayment", "/credits-debits"],
  EXPENSE: ["Scheduled expense", "/scheduled"],
};
export interface Forecast {
  upcoming: { name: string; date: string; amount: number | null; kind: keyof typeof types }[];
  weekCount: number;
  weekTotal: number;
  weekUnpriced: number;
  overdue: number;
}

const date = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const percent = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

function Metric({ label, icon: Icon, amount, tone, children }: {
  label: string; icon: IconType; amount?: number; tone: string; children: ReactNode;
}) {
  return <Card className="min-w-0 p-4 [overflow-wrap:anywhere]">
    <div className="flex items-center justify-between gap-2 text-sm font-semibold text-muted">
      {label}<Icon className={"shrink-0 " + tone} aria-hidden size={18} />
    </div>
    <strong className={"my-2 block text-xl tabular-nums xl:text-2xl " + tone}>{amount == null ? "—" : money(amount)}</strong>
    <div className="text-xs leading-5 text-muted">{children}</div>
  </Card>;
}

function Comparison({ current, previous, expense }: { current: number; previous: number; expense?: boolean }) {
  if (previous === 0) return <>Previously {money(0)}</>;
  if (current === previous) return <>Unchanged · {money(previous)}</>;
  const up = current > previous;
  const change = Math.abs((current - previous) / previous * 100);
  return <><span className={up === !!expense ? "text-danger" : "text-success-text"}>
    {up ? "↑" : "↓"} {change < 0.1 ? "<0.1" : percent.format(change)}%
  </span> from {money(previous)}</>;
}

export function Overview({ summary, worth }: { summary?: Summary; worth?: Worth }) {
  return <section aria-label="Monthly overview">
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Metric label="Net Worth" icon={FiBarChart2} amount={worth?.total} tone={worth && worth.total < 0 ? "text-danger" : "text-accent-dark"}>
        Assets less debts
      </Metric>
      <Metric label="Income" icon={FiArrowDownLeft} amount={summary?.income} tone="text-success-text">
        {summary && <Comparison current={summary.income} previous={summary.previousIncome} />}
      </Metric>
      <Metric label="Expenses" icon={FiArrowUpRight} amount={summary?.expense} tone="text-danger">
        {summary && <Comparison current={summary.expense} previous={summary.previousExpense} expense />}
      </Metric>
      <Metric label="Savings" icon={FiTrendingUp} amount={summary?.saved} tone={summary && summary.saved < 0 ? "text-danger" : "text-fg"}>
        {summary && (summary.savingsRate == null ? "No income recorded" : "Savings rate · " + percent.format(summary.savingsRate) + "%")}
      </Metric>
    </div>
    {summary && <p className="mt-2 text-xs leading-5 text-muted">Month to date compared with {summary.previousThrough.endsWith("-01") ? "" : "1–"}{date(summary.previousThrough)}. Savings equal dashboard income less expenses, including full investment payouts.</p>}
  </section>;
}

export function Upcoming({ forecast, today }: { forecast: Forecast; today: string }) {
  return <Card className="min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>Upcoming Payments</h2><Link to="/scheduled" className="text-sm font-semibold text-accent-dark">View schedule →</Link>
    </div>
    {!forecast.upcoming.length && <p className="mt-4 text-sm text-muted">No dated payments outstanding.</p>}
    <ul className="mt-2 divide-y divide-border">
      {forecast.upcoming.map((item, i) => {
        const [type, path] = types[item.kind];
        const late = item.date < today;
        return <li key={i}>
          <Link to={path} className="flex items-center gap-3 py-3 text-sm hover:text-accent-dark">
            <span className="rounded-xl bg-accent-soft p-2 text-accent-dark max-[380px]:hidden"><FiCalendar aria-hidden /></span>
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <strong>{item.name}</strong>
              <p className="mt-1 text-xs text-muted">{type} · <span className={late ? "text-danger" : ""}>
                {late && "Overdue · "}{item.date === today ? "Today" : date(item.date)}
              </span></p>
            </div>
            <span className="max-w-[45%] text-right font-semibold tabular-nums [overflow-wrap:anywhere]">{item.amount == null ? "Amount pending" : money(item.amount)}</span>
          </Link>
        </li>;
      })}
    </ul>
  </Card>;
}

export function Insights({ forecast, summary, budgets, available }: {
  forecast?: Forecast; summary?: Summary; budgets?: Budget[]; available?: number;
}) {
  const notices: { text: string; to: string; icon: IconType; tone: string }[] = [];
  if (available != null && available < 0) notices.push({ text: "Savings and commitments exceed cash and bank balances by " + money(-available) + ".", to: "/plans", icon: FiFlag, tone: "text-danger" });
  if (forecast?.overdue) notices.push({ text: forecast.overdue + (forecast.overdue === 1 ? " payment is overdue." : " payments are overdue."), to: "/scheduled", icon: FiClock, tone: "text-danger" });
  if (forecast?.weekCount) notices.push({
    text: forecast.weekCount + (forecast.weekCount === 1 ? " payment due" : " payments due") + " in the next 7 days · " +
      (forecast.weekUnpriced === forecast.weekCount ? "Amounts pending" : money(forecast.weekTotal) + (forecast.weekUnpriced ? " plus " + forecast.weekUnpriced + " unpriced" : "")),
    to: "/scheduled", icon: FiCalendar, tone: "text-accent-dark",
  });
  for (const budget of budgets ?? []) {
    const { remaining, percent: used } = progress(budget);
    if (used >= 80) notices.push({
      text: budget.name + (remaining < 0 ? " budget exceeded by " + money(-remaining) : " · " + used + "% of budget used"),
      to: "/budgets", icon: FiFlag, tone: used >= 100 ? "text-danger" : "text-warning-text",
    });
  }
  if (summary?.maturity) notices.push({
    text: summary.maturity.name + " matures on " + date(summary.maturity.date) + ".",
    to: "/investments", icon: FiCalendar, tone: "text-accent-dark",
  });
  if (summary?.goal) notices.push({
    text: summary.goal.name + " · " + summary.goal.percent + "% of your savings goal reached.",
    to: "/savings-goals", icon: FiFlag, tone: "text-success-text",
  });
  if (summary && summary.previousExpense !== summary.expense) {
    const delta = summary.expense - summary.previousExpense;
    notices.push({ text: "Spending is " + money(Math.abs(delta)) + (delta > 0 ? " higher" : " lower") + " than in the comparison period.",
      to: "/reports", icon: FiBarChart2, tone: delta > 0 ? "text-warning-text" : "text-success-text" });
  }
  return <Card className="min-w-0">
    <h2>Financial Insights</h2>
    {!notices.length && <p className="mt-4 text-sm text-muted">No new insights for this month.</p>}
    <ul className="mt-3 space-y-2">
      {notices.map(({ text, to, icon: Icon, tone }, i) => <li key={i}>
        <Link className="flex items-center gap-3 rounded-xl bg-surface-2 p-3 text-sm leading-5 hover:bg-accent-soft" to={to}>
          <Icon className={"shrink-0 " + tone} aria-hidden size={18} /><span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
        </Link>
      </li>)}
    </ul>
  </Card>;
}
