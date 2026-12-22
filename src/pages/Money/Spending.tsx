import { Overview, Upcoming, Insights, type Worth, type Forecast } from "../DashboardPage/Overview";
import type { Summary } from "../DashboardPage/dashboard";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import Card from "@/components/Card/Card";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { apiRequest } from "@/services/apiClient/apiClient";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { currentMonth } from "../ReportsPage/reportDates";
import { useBudgets } from "./budget";

interface Available {
  through: string;
  today: string;
  dailyLimit: number;
  daysLeft: number;
  netWorth: Worth;
  forecast: Forecast;
  liquid: number;
  savings: number;
  plans: number;
  installments: number;
  scheduled: number;
  unpriced: number;
  available: number;
}

export default function Spending({ summary }: { summary?: Summary }) {
  const { user } = useAuth();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const month = currentMonth().from.slice(0, 7);
  const budgets = useBudgets(month);
  const query = useQuery({
    queryKey: ["availability", user?.id, month, timeZone], meta: { requiresAuth: true },
    enabled: !!user, refetchInterval: 60_000,
    queryFn: ({ signal }) => apiRequest<Available>("/availability", { signal, auth: true, query: { timeZone } }),
  });
  const data = query.data;
  const worth = data?.netWorth;
  return <>
    <Overview summary={summary} worth={worth} />
    <Card className="[overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>Available to spend</h2>
      <div className="flex gap-4 text-sm font-semibold text-accent-dark">
        <Link to="/transfers">Transfers</Link><Link to="/budgets">Budgets</Link>
      </div>
    </div>
    {query.isError ? <button onClick={() => void query.refetch()}>Unable to load balance. Retry</button> : data && <>
      <div className="my-2 flex flex-wrap items-center justify-between gap-3">
        <strong className={"text-2xl " + (data.available < 0 ? "text-danger" : "text-success-text")}>{money(data.available)}</strong>
        {data.dailyLimit != null && <div className="rounded-xl bg-accent-soft px-3 py-2 text-sm">
          Daily spending limit · <strong className="text-accent-dark">{money(data.dailyLimit)}</strong>
          <span className="ml-2 text-xs text-muted">{data.daysLeft === 1 ? "Today" : data.daysLeft + " days including today"}</span>
        </div>}
      </div>
      <p className="mt-1 text-xs text-muted">After savings and commitments through {new Date(data.through + "T12:00:00").toLocaleDateString("en-IN", { dateStyle: "medium" })}, including overdue payments and undated plan items.</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm md:grid-cols-5">
        {Object.entries({ "Cash and banks": data.liquid, EMIs: data.installments, "Other schedules": data.scheduled, "Expense plans": data.plans }).map(([label, value]) =>
          <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-semibold">{money(value)}</dd></div>)}
        <div><dt className="text-xs font-semibold text-accent-dark"><Link to="/savings-goals">Savings Goals →</Link></dt>
          <dd className="font-semibold">{money(data.savings ?? 0)}</dd></div>
      </dl>
      {worth && <details className="mt-4 border-t border-border pt-3 text-sm">
        <summary className="cursor-pointer font-semibold">Net worth breakdown</summary>
        <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
          {Object.entries({ "Cash and banks": data.liquid, "Investment principal": worth.investments,
            "Money lent": worth.receivable, "Loan debt": -worth.borrowed, "Card debt": -worth.cards }).map(([name, amount]) =>
            <div key={name}><dt className="text-xs text-muted">{name}</dt><dd className="font-semibold">{money(amount || 0)}</dd></div>)}
        </dl>
        <p className="mt-2 text-xs text-muted">Includes savings within cash and bank balances. Investment values use recorded principal.</p>
      </details>}
      {data.unpriced > 0 && <p className="mt-2 text-sm text-amber-600">Excluded {data.unpriced} scheduled payments with unknown amounts.</p>}
    </>}
    {budgets.isError && <button onClick={() => void budgets.refetch()}>Unable to load budget alerts. Retry</button>}
    </Card>
    <div className="grid gap-5 lg:grid-cols-2">
      {data?.forecast && <Upcoming forecast={data.forecast} today={data.today} />}
      <Insights forecast={data?.forecast} summary={summary} budgets={budgets.data} available={data?.available} />
    </div>
  </>;
}
