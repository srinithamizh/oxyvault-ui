import LendingCard from "./LendingCard";
import { FiArrowDownLeft, FiPlus } from "react-icons/fi";
import Button from "@/components/Button/Button";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { contributionDate, displayDate, today, usesReceipt, investmentTypes, type Loan } from "./loans";

export default function SavingsDetails({ loan, pay, selected }: { selected: boolean; loan: Loan; pay: () => void }) {
  const count = loan.contributionCount ?? 1;
  const payments = loan.payments.filter(p => p.contributionNumber).sort((a, b) => a.contributionNumber! - b.contributionNumber!);
  const paid = 1 + payments.length;
  const complete = paid === count;
  const variable = usesReceipt(loan.kind);
  const maturity = loan.maturityDate!;
  const payout = loan.payments.find(p => !p.contributionNumber);
  const interest = payout?.interest ?? loan.expectedInterest ?? 0;
  const forecast = loan.kind === "RD" ? count * loan.firstContribution! : loan.principal;
  const due = complete ? maturity : contributionDate(loan.startDate!, loan.frequency!, paid);
  return <LendingCard title={loan.name} type={loan.kind && loan.kind !== "DEBIT" ? investmentTypes[loan.kind] : "Investment"} selected={selected}
    action={!loan.settledOn && loan.outstanding > 0 && <Button variant="secondary" icon={complete ? FiArrowDownLeft : FiPlus}
      disabled={complete && !variable && maturity > today()} onClick={pay}>
      {complete ? "Record payout" : "Add contribution"}
    </Button>}>
    <p className="text-xs text-muted">{loan.provider} · {displayDate(loan.startDate!)}{!variable && " – " + displayDate(maturity)}</p>
    {loan.settledOn && <p className="mt-2 text-sm text-success-text">Received {displayDate(loan.settledOn)}</p>}
    <dl className="my-4 grid gap-4 rounded-xl bg-surface-2 p-4 text-sm sm:grid-cols-3">
      <div><dt className="text-xs text-muted">Total deposited</dt><dd className="font-bold">{money(loan.principal)}</dd></div>
      <div><dt className="text-xs text-muted">{variable ? "Net gain / loss" : payout ? "Interest received" : "Expected interest"}</dt><dd className="font-bold">{variable && !payout ? "Pending payout" : money(interest)}</dd></div>
      <div><dt className="text-xs text-muted">{payout ? "Payout received" : variable ? "Payout" : "Expected payout"}</dt>
        <dd className="font-bold">{variable && !payout ? "Enter at payout" : money((Math.round(forecast * 100) + Math.round(interest * 100)) / 100)}</dd></div>
    </dl>
    <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
      <span>{paid} of {count} contributions {loan.frequency && "· " + loan.frequency.toLowerCase()}</span>
      {!payout && complete && variable && <strong className="text-success-text">Ready for payout</strong>}
      {!payout && !(complete && variable) && <strong className={due < today() ? "text-danger" : "text-accent-dark"}>
        {complete ? "Maturity" : "Next contribution"} · {displayDate(due)}
      </strong>}
    </div>
    <progress aria-label={"Contributions for " + loan.name} className="my-2 h-2 w-full accent-accent" value={paid} max={count} />
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold text-accent-dark">Contribution history</summary>
      <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-border">
        <table aria-label={"Contribution history for " + loan.name} className="w-full min-w-[580px] text-left tabular-nums">
          <thead className="sticky top-0 bg-surface-2 text-xs text-muted">
            <tr>
              <th scope="col" className="p-3">Contribution</th>
              <th scope="col" className="p-3">Date</th>
              <th scope="col" className="p-3">Account</th>
              <th scope="col" className="p-3">Payment method</th>
              <th scope="col" className="p-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            <tr className="hover:bg-surface-2/50">
              <th scope="row" className="p-3 font-medium">First deposit</th>
              <td className="whitespace-nowrap p-3">{displayDate(loan.startDate!)}</td>
              <td className="p-3 text-muted">—</td>
              <td className="p-3 text-muted">—</td>
              <td className="p-3 text-right font-semibold">{money(loan.firstContribution!)}</td>
            </tr>
            {payments.map(p => <tr key={p.transactionId} className="hover:bg-surface-2/50">
              <th scope="row" className="p-3 font-medium">#{p.contributionNumber}</th>
              <td className="whitespace-nowrap p-3">{displayDate(p.paidOn)}</td>
              <td className="p-3">{p.account}</td>
              <td className="p-3">{p.method}</td>
              <td className="p-3 text-right font-semibold">{money(p.principal)}</td>
            </tr>)}
          </tbody>
          <tfoot className="border-t border-border bg-surface-2">
            <tr>
              <th scope="row" colSpan={4} className="p-3">Total deposited</th>
              <td className="p-3 text-right font-bold">{money(loan.principal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </details>
  </LendingCard>;
}
