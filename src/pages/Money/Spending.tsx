import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import Card from "@/components/Card/Card";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { apiRequest } from "@/services/apiClient/apiClient";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { currentMonth } from "../ReportsPage/reportDates";
import { progress, useBudgets } from "./budget";

interface Available {
  through: string;
  liquid: number;
  savings: number;
  plans: number;
  installments: number;
  scheduled: number;
  unpriced: number;
  available: number;
}

export default function Spending() {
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
  return <Card className="[overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>Available to spend</h2>
      <div className="flex gap-4 text-sm font-semibold text-accent-dark">
        <Link to="/transfers">Transfers</Link><Link to="/budgets">Budgets</Link>
      </div>
    </div>
    {query.isError ? <button onClick={() => void query.refetch()}>Unable to load balance. Retry</button> : data && <>
      <strong className={"mt-2 block text-2xl " + (data.available < 0 ? "text-danger" : "text-success-text")}>{money(data.available)}</strong>
      <p className="mt-1 text-xs text-muted">After savings and commitments through {new Date(data.through + "T12:00:00").toLocaleDateString("en-IN", { dateStyle: "medium" })}, including overdue payments and undated plan items.</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm md:grid-cols-5">
        {Object.entries({ "Cash and banks": data.liquid, EMIs: data.installments, "Other schedules": data.scheduled, "Expense plans": data.plans }).map(([label, value]) =>
          <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-semibold">{money(value)}</dd></div>)}
        <div><dt className="text-xs font-semibold text-accent-dark"><Link to="/savings-goals">Savings Goals →</Link></dt>
          <dd className="font-semibold">{money(data.savings ?? 0)}</dd></div>
      </dl>
      {data.unpriced > 0 && <p className="mt-2 text-sm text-amber-600">Excluded {data.unpriced} scheduled payments with unknown amounts.</p>}
    </>}
    {budgets.isError && <button onClick={() => void budgets.refetch()}>Unable to load budget alerts. Retry</button>}
    {budgets.data?.map(row => {
      const { percent } = progress(row);
      return percent >= 80 && <Link key={row.scope} to="/budgets" className={"mt-3 block text-sm font-semibold " + (percent >= 100 ? "text-danger" : "text-amber-600")}>
        {row.name} · {percent}% of budget used
      </Link>;
    })}
  </Card>;
}
