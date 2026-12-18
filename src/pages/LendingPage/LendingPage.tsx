import LendingCard from "./LendingCard";
import { useSearchParams, Link, Navigate, Route, Routes } from "react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FiArrowDownLeft, FiArrowUpRight, FiPlus, FiTrendingUp } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import PageHeader from "@/components/PageHeader/PageHeader";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { displayDate, getInvestments, getLoans, today, type Direction, type Loan } from "./loans";
import SavingsDetails from "./SavingsDetails";
import LoanForm from "./LoanForm";
import SectionNav from "@/components/SectionNav/SectionNav";
import SiteFooter from "@/components/SiteFooter/SiteFooter";
import SourcesProvider from "@/features/settings/sources/SourcesProvider/SourcesProvider";
import PaymentMethodsProvider from "@/features/settings/paymentMethods/PaymentMethodsProvider/PaymentMethodsProvider";

function LoanDetails({ loan, pay, selected }: { loan: Loan; pay: () => void; selected: boolean }) {
  const [expanded, setExpanded] = useState(selected);
  const next = loan.installments.find(i => !i.paidOn);
  const count = loan.installments.length;
  const interest = (count ? loan.installments : loan.payments).reduce((sum, i) => sum + i.interest, 0);
  const settled = !loan.outstanding;
  const paid = loan.principal - loan.outstanding;
  return <LendingCard title={loan.name} type={count ? "EMI" : "Flexible repayment"} selected={selected}
    action={!settled && <Button variant="secondary" icon={FiPlus} onClick={pay}>
      {next ? "Mark EMI " + next.sequenceNumber + " paid" : "Record repayment"}
    </Button>}>
    <p className="text-xs text-muted">{[loan.provider, loan.startDate && displayDate(loan.startDate),
      loan.legacySourceId && "Imported opening balance", loan.annualRate != null && loan.annualRate + "% p.a.",
      count > 0 && count + " monthly instalments", loan.emi != null && "EMI " + money(loan.emi)].filter(Boolean).join(" · ")}</p>
    {settled && <p className="mt-2 text-sm text-success-text">Settled {loan.settledOn && displayDate(loan.settledOn)}</p>}
    <dl className="my-4 grid grid-cols-2 gap-4 rounded-xl bg-surface-2 p-4 text-sm tabular-nums lg:grid-cols-4">
      {[[loan.legacySourceId ? "Opening balance" : "Principal", money(loan.principal)],
        ["Outstanding principal", money(loan.outstanding)], [count ? "Total interest" : "Interest recorded", money(interest)],
        [count ? "Total repayment" : "Principal repaid", money(count ? loan.principal + interest : paid)]].map(([label, value]) =>
          <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 font-bold">{value}</dd></div>)}
    </dl>
    <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
      <span>{count ? loan.payments.length + " of " + count + " instalments paid" : money(paid) + " principal repaid"}</span>
      {next && <strong className={next.dueDate < today() ? "text-danger" : "text-accent-dark"}>
        {next.dueDate < today() ? "Overdue" : "Next EMI"} · {displayDate(next.dueDate)} · {money(next.principal + next.interest)}
      </strong>}
    </div>
    <progress aria-label={"Repayment progress for " + loan.name} className="my-2 h-2 w-full accent-accent"
      value={count ? loan.payments.length : paid} max={count || loan.principal || 1} />
    {loan.legacySourceId && !settled && <p className="my-2 text-xs text-muted">
      Imported without a repayment schedule. Record the principal and interest for each payment.
    </p>}
    {count > 0 && <div className="mt-2 text-sm">
      <Button variant="secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        EMI schedule ({count}) <span aria-hidden="true">{expanded ? "−" : "+"}</span>
      </Button>
      {expanded && <>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[650px] text-left tabular-nums">
          <thead className="bg-surface-2 text-xs text-muted"><tr>
            {["EMI", "Due date", "Principal", "Interest", "Amount", "Status"].map(h => <th key={h} className="p-3">{h}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-border">
            {loan.installments.map(i => <tr key={i.sequenceNumber}>
              <td className="p-3">{i.sequenceNumber}</td><td className="p-3">{displayDate(i.dueDate)}</td>
              <td className="p-3">{money(i.principal)}</td><td className="p-3">{money(i.interest)}</td>
              <td className="p-3">{money(i.principal + i.interest)}</td>
              <td className="p-3">{i.paidOn ? <span className="text-success-text">Paid {displayDate(i.paidOn)}</span>
                : i === next ? <Button variant="secondary" onClick={pay}>Mark paid</Button>
                : i.dueDate < today() ? "Overdue" : "Pending"}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      </>}
    </div>}
    {loan.payments.length > 0 && <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold text-accent-dark">Payment history ({loan.payments.length})</summary>
      <ul className="divide-y divide-border">{loan.payments.map(p => <li className="flex flex-wrap justify-between gap-2 py-3" key={p.transactionId}>
        <span>{displayDate(p.paidOn)} · {p.account} · {p.method}</span>
        <span>{money(p.principal)} principal + {money(p.interest)} interest</span>
      </li>)}</ul>
    </details>}
  </LendingCard>;
}

function LoanSection({ direction, loans, focus, investments = false }: { investments?: boolean; direction: Direction; loans: Loan[]; focus?: Loan }) {
  const credit = direction === "CREDIT";
  const title = investments ? "Portfolio" : credit ? "Credits" : "Debits";
  const Icon = investments ? FiTrendingUp : credit ? FiArrowDownLeft : FiArrowUpRight;
  const [settled, setSettled] = useState(focus?.outstanding === 0);
  const [savedId, setSavedId] = useState<string>();
  const [dialog, setDialog] = useState<Loan | "add" | null>(null);
  const visible = loans.filter(loan => (loan.outstanding === 0) === settled);
  const total = visible.reduce((sum, item) => sum + (settled ? item.principal : item.outstanding), 0);
  return <Card aria-label={title} className="min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className={"grid size-11 place-items-center rounded-xl " + (investments ? "bg-accent-soft text-accent-dark" : credit ? "bg-success-soft text-success-text" : "bg-danger-soft text-danger")}>
          <Icon size={22} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg">{title}</h2>
          <p className="text-sm text-muted">{investments ? "Deposits, savings schemes and mutual funds" : credit ? "Money you borrowed" : "Money you lent"}</p>
        </div>
      </div>
      {!focus && <Button icon={FiPlus} onClick={() => setDialog("add")}>{investments ? "Add investment" : credit ? "Add credit" : "Add debit"}</Button>}
    </div>
    <div className="my-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex rounded-xl border border-border bg-surface-2 p-1">
        {[false, true].map(value => <button key={String(value)} aria-pressed={settled === value}
          className={"rounded-lg px-3 py-2 text-sm font-semibold " + (settled === value ? "bg-surface text-accent-dark shadow-card" : "text-muted")}
          onClick={() => setSettled(value)}>
          {investments ? (value ? "Completed" : "Active") : value ? "Settled" : "Unsettled"} ({loans.filter(loan => (loan.outstanding === 0) === value).length})
        </button>)}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-xs text-muted">{investments ? "Total invested" : settled ? "Settled principal" : credit ? "Principal to repay" : "Principal to receive"}</span>
        <strong className="text-xl tabular-nums">{money(total)}</strong>
      </div>
    </div>
    {!visible.length && <p className="border-t border-border py-7 text-center text-sm text-muted">
      No {investments ? (settled ? "completed investments" : "active investments") : (settled ? "settled " : "unsettled ") + title.toLowerCase()}
    </p>}
    {visible.map(loan => {
      const selected = loan.id === (savedId ?? focus?.id);
      const Details = loan.kind && loan.kind !== "DEBIT" ? SavingsDetails : LoanDetails;
      return <Details key={loan.id + String(selected)} loan={loan} selected={selected} pay={() => setDialog(loan)} />;
    })}
    {dialog && (
      <SourcesProvider>
        <PaymentMethodsProvider>
          <LoanForm investments={investments} direction={direction} loan={dialog === "add" ? undefined : dialog} close={saved => {
            if (saved) {
              setSettled(saved.outstanding === 0);
              setSavedId(saved.id);
            }
            setDialog(null);
          }} />
        </PaymentMethodsProvider>
      </SourcesProvider>
    )}
  </Card>;
}

const sections = [
  { label: "Credits", path: "credits", direction: "CREDIT", icon: FiArrowDownLeft },
  { label: "Debits", path: "debits", direction: "DEBIT", icon: FiArrowUpRight },
] as const;

export default function LendingPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["loans", user?.id], queryFn: getLoans, staleTime: 60_000, meta: { requiresAuth: true },
  });
  const [params] = useSearchParams();
  const id = params.get("loan");
  const focus = id ? query.data?.find(loan => loan.id === id || loan.legacySourceId === id) : undefined;
  if (id && query.isSuccess && !focus) return <Navigate replace to={"/investments?loan=" + encodeURIComponent(id)} />;
  const target = focus?.direction === "DEBIT" ? "debits" : "credits";
  const redirect = "/credits-debits/" + target + (focus ? "?loan=" + encodeURIComponent(focus.id) : "");

  return <div className="flex flex-1 flex-col gap-[22px]">
    <PageHeader title={t("nav.creditsDebits")} subtitle="Track money borrowed, money lent and repayments." />
    <div className="grid grid-cols-[210px_minmax(0,1fr)] items-start gap-4 max-[800px]:grid-cols-1">
      <SectionNav label="Loan sections" sections={sections.map(item => ({ ...item, path: "/credits-debits/" + item.path }))} />
      <div className="flex min-w-0 flex-col gap-[15px]">
        {query.isError ? <Card role="alert">Couldn’t load loans. <Button variant="ghost" onClick={() => void query.refetch()}>Retry</Button></Card>
          : query.isPending ? <Card role="status">{t("common.loading")}</Card> :
          <Routes>
            {sections.map(({ direction, path, label }) => <Route key={path} path={path} element={
              focus && focus.direction !== direction ? <Navigate replace to={redirect} /> : <>
                {focus && <Link className="text-sm font-semibold text-accent-dark" to={"/credits-debits/" + path}>← All {label.toLowerCase()}</Link>}
                <LoanSection key={focus?.id ?? direction} direction={direction} focus={focus}
                  loans={focus ? [focus] : query.data.filter(loan => loan.direction === direction)} />
              </>
            } />)}
            <Route path="*" element={<Navigate replace to={redirect} />} />
          </Routes>}
      </div>
    </div>
    <SiteFooter className="mt-auto pt-6" />
  </div>;
}

export function InvestmentsPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const id = params.get("loan");
  const query = useQuery({
    queryKey: ["investments", user?.id], queryFn: getInvestments, staleTime: 60_000, meta: { requiresAuth: true },
  });
  const focus = query.data?.find(item => item.id === id);
  return <div className="flex min-w-0 flex-1 flex-col gap-5">
    <PageHeader title="Investments" subtitle="Track contributions, payouts and investment returns." />
    {id && <Link className="text-sm font-semibold text-accent-dark" to="/investments">← All investments</Link>}
    {query.isError ? <Card role="alert">Couldn’t load investments. <Button variant="ghost" onClick={() => void query.refetch()}>Retry</Button></Card>
      : query.isPending ? <Card role="status">Loading investments…</Card>
      : id && !focus ? <Card>Investment unavailable.</Card>
      : <LoanSection investments key={focus?.id ?? "portfolio"} direction="DEBIT" focus={focus} loans={focus ? [focus] : query.data} />}
    <SiteFooter className="mt-auto pt-6" />
  </div>;
}
