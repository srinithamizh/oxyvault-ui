import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FiArrowDownLeft, FiArrowUpRight, FiEye, FiEyeOff, FiPlus } from "react-icons/fi";
import { getSourceTypeOption } from "@/features/settings/sources/sourceTypes/sourceTypes";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import Card from "@/components/Card/Card";
import PageHeader from "@/components/PageHeader/PageHeader";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { useSources } from "@/hooks/useSources/useSources";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import Spending from "../Money/Spending";
import Charts from "./Charts";
import { getDashboard, type Dashboard } from "./dashboard";

const linkStyle = "flex items-center gap-1 text-sm font-semibold text-accent-dark hover:underline";

const accountLabels = {
  cash: "Cash",
  savings: "Savings Account",
  current: "Current Account",
  bank: "Bank Account",
  card: "Credit Card",
  loan: "Loan",
};

function Accounts() {
  const { sources, error, loading, reloadSources } = useSources();
  const [hidden, hide] = useState(false);
  return <section aria-labelledby="account-heading">
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <h2 id="account-heading">Account Overview</h2>
      <div className="flex items-center gap-4">
        <button aria-label={hidden ? "Show balances" : "Hide balances"} onClick={() => hide(!hidden)} className="text-muted">
          {hidden ? <FiEyeOff /> : <FiEye />}
        </button>
        <Link className={linkStyle} to="/settings/sources"><FiPlus /> Manage accounts</Link>
      </div>
    </div>
    {error ? <button className="p-5 text-danger" onClick={() => void reloadSources()}>Couldn’t load accounts. Retry</button>
      : !sources.length ? <p className="p-5 text-sm text-muted">{loading ? "Loading accounts…" : "No accounts yet"}</p>
      : <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
        {sources.map(source => {
          const kind = source.type === "bank" ? source.accountType ?? "bank" : source.type;
          const { icon: Icon } = getSourceTypeOption(source.type);
          const label = accountLabels[kind];
          const lent = source.type === "loan" && source.direction === "DEBIT";
          const debt = kind === "card" || (kind === "loan" && !lent);
          return <li key={source.id} className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-5 shadow-card">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <Icon size={23} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="break-words">{source.name}</h3>
                <p className="mt-0.5 text-xs text-muted">
                  {kind === "cash" && source.name.toLowerCase() === "cash" ? "Cash on hand" : label}
                  {"lastFour" in source && source.lastFour && <span className="ml-2 whitespace-nowrap">•••• {source.lastFour}</span>}
                </p>
              </div>
            </div>
            <div className="mt-auto pt-5">
              <p className="text-xs text-muted">{lent ? "To receive" : debt ? "Outstanding balance" : "Current balance"}</p>
              <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-fg [overflow-wrap:anywhere]">
                {hidden ? "₹ ••••••" : money(source.balance)}
              </p>
            </div>
          </li>;
        })}
      </ul>}
  </section>;
}

function Recent({ entries }: { entries: Dashboard["recent"] }) {
  return <Card>
    <div className="mb-3 flex flex-wrap justify-between gap-2">
      <h2>Recent Transactions</h2><Link className={linkStyle} to="/reports">View reports →</Link>
    </div>
    {!entries.length && <p className="py-5 text-sm text-muted">No transactions this month</p>}
    <ul className="divide-y divide-border">
      {entries.map(item => {
        const income = item.type === "INCOME";
        return <li key={item.id} className="flex items-center gap-3 py-3 text-sm">
          <span className={"rounded-full p-2 " + (income ? "bg-success-soft text-success-text" : "bg-danger/10 text-danger")}>
            {income ? <FiArrowDownLeft /> : <FiArrowUpRight />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{item.description}</p>
            <p className="truncate text-xs text-muted">{item.category} · {item.source}</p>
          </div>
          <div className="text-right">
            <strong className={income ? "text-success-text" : "text-danger"}>{income ? "+" : "−"}{money(item.amount)}</strong>
            <p className="text-xs text-muted">{new Date(item.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
          </div>
        </li>;
      })}
    </ul>
  </Card>;
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const query = useQuery({
    queryKey: ["dashboard", user?.id, zone],
    queryFn: ({ signal }) => getDashboard(zone, signal),
    enabled: !!user,
    meta: { requiresAuth: true },
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });
  return <div className="grid min-w-0 grid-cols-1 gap-5">
    <PageHeader title={t("nav.dashboard")} subtitle={new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" })} />
    {query.isPending && <Card role="status">{t("common.loading")}</Card>}
    {query.isError && <Card role="alert">Couldn’t refresh the dashboard. <button className="text-accent-dark underline" onClick={() => void query.refetch()}>Retry</button></Card>}
    <Spending summary={query.data?.summary} />
    {query.data && <Charts data={query.data} />}
    <Accounts />
    {query.data && <Recent entries={query.data.recent} />}
  </div>;
}
