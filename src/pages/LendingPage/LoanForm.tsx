import { requestId as createRequestId } from "@/utils/requestId";
import DateField from "@/components/DateTimePicker/DateField";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import Button from "@/components/Button/Button";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import Modal from "@/components/Modal/Modal";
import SegmentedControl from "@/components/SegmentedControl/SegmentedControl";
import TextField from "@/components/TextField/TextField";
import { useSources } from "@/hooks/useSources/useSources";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { expireInactiveFinances, queryKeys } from "@/data/queryClient";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { ApiError } from "@/services/apiClient/apiClient";
import { contributionDate, displayDate, investmentTypes, usesReceipt, postInvestment, postLoan, today, type DebitKind, type Direction, type Loan } from "./loans";

interface Props {
  investments?: boolean;
  direction: Direction;
  loan?: Loan;
  close: (saved?: Loan) => void;
}

export default function LoanForm({ investments = false, direction, loan, close }: Props) {
  const credit = direction === "CREDIT";
  const [kind, setKind] = useState<DebitKind>(loan?.kind ?? (investments ? "RD" : "DEBIT"));
  const savings = kind !== "DEBIT";
  const fixed = kind === "RD" || kind === "SIP";
  const single = kind === "FD" || kind === "MF";
  const variable = usesReceipt(kind);
  const [frequency, setFrequency] = useState("MONTHLY");
  const [count, setCount] = useState("12");
  const payout = Boolean(savings && loan && loan.payments.length + 1 === loan.contributionCount);
  const actualPayout = payout && variable;
  const [received, setReceived] = useState("");
  const missingReceipt = actualPayout && !(Number(received) > 0);
  const difference = (Math.round(Number(received) * 100) - Math.round((loan?.principal ?? 0) * 100)) / 100;
  const incoming = savings ? payout : loan ? !credit : credit;
  const next = loan?.installments.find(i => !i.paidOn);
  const { sources, loading, error, reloadSources } = useSources();
  const { methods, loading: methodsLoading, error: methodError, reloadMethods } = usePaymentMethods();
  const accounts = sources.filter(s => s.type === "cash" || s.type === "bank");
  const { user } = useAuth();
  const client = useQueryClient();
  const [requestId] = useState(createRequestId);
  const [plan, setPlan] = useState<"emi" | "flex">(credit ? "emi" : "flex");
  const [sourceId, setSource] = useState("");
  const [chosenMethod, setMethod] = useState("");
  const [date, setDate] = useState(today);
  const maturity = !loan && kind === "RD" && date && Number.isInteger(Number(count)) && Number(count) > 0 && Number(count) <= 10000
    ? contributionDate(date, frequency, Number(count)) : "";
  const [amount, setAmount] = useState(loan && !payout && savings ? (fixed ? String(loan.firstContribution) : "") : loan ? String(loan.outstanding) : "");
  const [interest, setInterest] = useState(payout ? String(loan?.expectedInterest ?? 0) : "0");
  const [rate, setRate] = useState("");
  const [months, setMonths] = useState("12");
  const r = Number(rate) / 1200;
  const estimate = r ? Number(amount) * r / (1 - (1 + r) ** -Number(months)) : Number(amount) / Number(months);
  const total = actualPayout ? Number(received) : savings && !payout ? Number(amount) : next ? next.principal + next.interest : Number(amount) + Number(interest);
  const account = accounts.find(item => item.id === sourceId);
  const cash = account?.type === "cash";
  const paymentId = cash ? methods.find(m => m.name.trim().toLowerCase() === "cash")?.id : chosenMethod;
  const missingMethod = !cash && !paymentId;
  const after = account ? (Math.round(account.balance * 100) + (incoming ? 1 : -1) * Math.round(total * 100)) / 100 : undefined;
  const insufficient = after !== undefined && after < 0;
  const title = savings && loan ? (payout ? "Record payout" : "Add contribution") : loan ? (next ? "Record EMI " + next.sequenceNumber : "Record repayment") : investments ? "Add investment" : credit ? "Add credit" : "Add debit";
  const save = useMutation({
    mutationFn: (body: object) => investments ? postInvestment(body, loan) : postLoan(body, loan),
    onSuccess: async saved => {
      const id = user?.id ?? "anonymous";
      expireInactiveFinances(client, id);
      client.setQueryData<Loan[]>([investments ? "investments" : "loans", id], current =>
        current?.some(item => item.id === saved.id)
          ? current.map(item => item.id === saved.id ? saved : item)
          : [saved, ...(current ?? [])]);
      await Promise.all([...(cash && !paymentId ? [queryKeys.paymentMethods(id)] : []), ["transactions", id], ["dashboard", id], queryKeys.sources(id),
        queryKeys.transactionCategories(id), ["schedules", id]].map(queryKey => client.invalidateQueries({ queryKey })));
      close(saved);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || missingMethod || missingReceipt || insufficient || save.isPending) return;
    const fields = new FormData(event.currentTarget);
    const movement = { sourceId, paymentId, date, requestId, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      notes: fields.get("notes") || undefined };
    if (loan && savings) {
      if (actualPayout) {
        save.mutate({ movement, payout: true, receivedAmount: Number(received) });
        return;
      }
      save.mutate(payout ? { movement, payout: true, interest: Number(interest) }
        : { movement, contributionNumber: loan.payments.length + 2, principal: Number(amount) });
    } else if (loan) {
      save.mutate(next ? { movement, installmentNumber: next.sequenceNumber }
        : { movement, principal: Number(amount), interest: Number(interest) });
    } else {
      save.mutate({ movement, direction, name: fields.get("name"), provider: fields.get("provider"), principal: Number(amount),
        ...(savings ? { kind, expectedInterest: variable ? undefined : Number(interest),
          ...(kind === "MF" ? {} : kind === "FD" ? { maturityDate: fields.get("maturity") }
            : { contributionCount: Number(count), frequency: kind === "CHIT" ? "MONTHLY" : frequency }),
        } : plan === "emi" ? { annualRate: Number(rate), months: Number(months), firstDue: fields.get("firstDue") } : {}) });
    }
  }

  const failure = save.error instanceof ApiError ? save.error.body : null;
  return <Modal title={title} description={loan?.name} onClose={() => { if (!save.isPending) close(); }}>
    <form onSubmit={submit} className="grid grid-cols-1 gap-4">
      {!loan && <>
        {investments && <fieldset>
          <legend className="mb-2 text-xs font-semibold text-muted">Investment type</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(investmentTypes).map(([value, label]) => <label key={value} className="cursor-pointer">
              <input type="radio" className="peer sr-only" name="kind" checked={kind === value} value={value}
                onChange={() => { setKind(value as DebitKind); setAmount(""); setInterest("0"); setFrequency("MONTHLY"); setCount("12"); }} />
              <span className="block rounded-lg border border-border px-3 py-2 text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-dark peer-focus-visible:outline">{label}</span>
            </label>)}
          </div>
        </fieldset>}
        {kind !== "DEBIT" ? <p className="text-sm text-muted">{{
          RD: "Recurring deposit · Pay a fixed amount each period.",
          FD: "Fixed deposit · Deposit once and collect at maturity.",
          CHIT: "Savings Scheme · Enter the actual amount each month.",
          MF: "Mutual fund · Record one lump sum and enter the actual proceeds at redemption.",
          SIP: "Systematic investment plan · Invest a fixed amount each period. Record redemption after the last contribution.",
        }[kind]} Saving records your first payment.</p> :
        <SegmentedControl<"emi" | "flex"> name="plan" label="Repayment plan" value={plan} onChange={setPlan}
          options={[{ value: "emi", label: "Monthly EMI" }, { value: "flex", label: "Flexible" }]} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField required name="name" label={savings ? "Investment name" : "Loan name"} maxLength={100} pattern=".*\S.*" placeholder={savings ? "Investment name" : "Personal loan"} />
          <TextField required name="provider" label={savings ? (kind === "CHIT" ? "Organiser" : "Bank or provider") : credit ? "Borrowed from" : "Lent to"} maxLength={100} pattern=".*\S.*" placeholder="Person or bank" />
        </div>
      </>}
      {savings ? <>
        {payout ? <p className="text-sm">{actualPayout ? "Total principal paid" : "Principal to receive"} <strong>{money(loan!.principal)}</strong></p> :
          <TextField required label={kind === "MF" ? "Investment amount (₹)" : kind === "FD" ? "Deposit amount (₹)" : "Contribution amount (₹)"}
            type="number" min="0.01" max="99999999999999" step="0.01" readOnly={!!loan && fixed}
            value={amount} onChange={e => setAmount(e.target.value)} />}
        {!loan && !single && <>
          {fixed && <DropdownSelect label="Frequency" value={frequency} onChange={v => setFrequency(v || "MONTHLY")}
            placeholder="Select frequency" options={["Daily", "Weekly", "Monthly", "Yearly"].map(label => ({ label, value: label.toUpperCase() }))} />}
          <TextField required label={kind === "CHIT" ? "Term (months)" : "Number of contributions"} type="number"
            min="1" max="10000" value={count} onChange={e => setCount(e.target.value)} />
        </>}
        {actualPayout && <>
          <TextField required label="Actual amount received (₹)" type="number" min="0.01" step="0.01"
            placeholder="Enter net proceeds" value={received} onChange={e => setReceived(e.target.value)} />
          <div aria-live="polite" className="flex flex-wrap justify-between gap-2 rounded-xl bg-surface-2 p-3 text-sm">
            <span>Difference from principal</span>
            {missingReceipt ? <span>—</span> : <strong className={difference < 0 ? "text-danger" : difference > 0 ? "text-success-text" : ""}>
              {difference > 0 ? (kind === "CHIT" ? "Net interest +" : "Gain +") + money(difference) : difference < 0 ? "Shortfall −" + money(-difference) : "Break-even ₹0"}
            </strong>}
          </div>
        </>}
        {(!loan || payout) && !variable && <TextField required label={payout ? "Actual interest (₹)" : "Expected total interest (₹)"}
          type="number" min="0" max="99999999999999" step="0.01" value={interest} onChange={e => setInterest(e.target.value)} />}
        {!loan && !variable && <p className="text-sm font-semibold text-accent-dark">Expected payout {money(Number(amount) * (kind === "RD" ? Number(count) : 1) + Number(interest))}</p>}
      </> : next ? <p className="rounded-xl bg-surface-2 p-3 text-sm">Principal {money(next.principal)} · Interest {money(next.interest)}</p> :
        <TextField required label={loan ? "Principal repaid (₹)" : "Loan amount (₹)"} type="number" min="0.01" max={loan?.outstanding ?? 99999999999999}
          step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />}
      {!savings && loan && !next && <TextField label="Interest (₹)" type="number" step="0.01" min="0" value={interest} onChange={e => setInterest(e.target.value)} />}
      {!savings && !loan && plan === "emi" && <>
        <div className="grid grid-cols-2 gap-3">
          <TextField required label="Annual interest (%)" type="number" step="0.0001" min="0" max="100" value={rate} onChange={e => setRate(e.target.value)} />
          <TextField required label="Term (months)" type="number" min="1" max="600" value={months} onChange={e => setMonths(e.target.value)} />
        </div>
        {rate && amount && Number(months) >= 1 && Number(months) <= 600 && Number(rate) >= 0 && Number.isFinite(estimate) && estimate > 0 && <div className="rounded-xl bg-accent-soft p-4 text-sm">
          <p className="font-semibold text-accent-dark">Estimated monthly EMI {money(estimate)}</p>
          <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs">
            <span>Total interest {money(estimate * Number(months) - Number(amount))}</span>
            <span>Total repayment {money(estimate * Number(months))}</span>
          </div>
        </div>}
      </>}
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField required label={savings ? (payout ? "Payout date" : "Deposit date") : loan ? "Payment date" : "Disbursement date"} type="date" max={today()}
          min={payout && !variable ? loan?.maturityDate : loan?.payments.at(-1)?.paidOn ?? loan?.startDate} value={date} onChange={next => setDate(next)} />
        {!loan && kind === "FD" && <DateField required label="Maturity date" name="maturity" type="date"
          min={date && new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)} />}
        {!savings && !loan && plan === "emi" && <DateField required name="firstDue" label="First EMI date" type="date"
          min={date && new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)} />}
      </div>
      {maturity && <p className="text-xs text-muted">Matures {displayDate(maturity)} · First payment included in the term.</p>}
      {error === "load" || methodError === "load" ? <Button variant="secondary" onClick={() => { void reloadSources(); void reloadMethods(); }}>Retry loading accounts and methods</Button>
        : loading || methodsLoading ? <p role="status">Loading accounts…</p> : <>
          <DropdownSelect label={incoming ? "Receive into" : "Pay from"} placeholder="Select bank or cash" value={sourceId} onChange={setSource}
            options={accounts.map(s => ({ value: s.id, label: s.name + " · " + money(s.balance) }))} />
          {cash ? <TextField label="Payment method" value="Cash" readOnly /> : <DropdownSelect label="Payment method" placeholder="Select payment method" value={chosenMethod} onChange={setMethod}
            options={methods.map(m => ({ value: m.id, label: m.name }))} />}
          {!accounts.length && <Link to="/settings/sources" className="text-accent-dark">Add a bank account</Link>}
          {!cash && !methods.length && <Link to="/settings/payment-methods" className="text-accent-dark">Add a payment method</Link>}
        </>}
      <TextField name="notes" label="Notes (optional)" maxLength={2000} />
      {!missingReceipt && <div aria-live="polite" className="rounded-xl bg-surface-2 p-3 text-sm">
        <p className={incoming ? "text-success-text" : "text-danger"}>Creates one {incoming ? "income" : "expense"} transaction for <strong>{money(total)}</strong>.</p>
        {!loan && (savings ? !single && Number(count) > 1 : plan === "emi") &&
          <p className="mt-2 text-muted">
            {kind === "CHIT" ? "Scheduled will ask for each contribution amount at 9 AM on its due date."
              : "Upcoming payments will be recorded automatically at 9 AM on their due dates using this account and payment method."}
            {" "}Manage these in Scheduled.
          </p>}
        {account && after !== undefined && <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-border pt-2">
          <span className="text-muted">{account.name} after transaction</span>
          <strong className={insufficient ? "text-danger" : "text-accent-dark"}>{money(after)}</strong>
        </div>}
        {insufficient && <p role="alert" className="mt-1 text-danger">Insufficient balance. Choose another account.</p>}
      </div>}
      {save.isError && <p role="alert" className="text-sm text-danger">
        {failure && typeof failure === "object" && "message" in failure ? String(failure.message) : "Couldn’t confirm this entry. Retry to check its status."}
      </p>}
      <div className="modal-actions">
        <Button variant="ghost" disabled={save.isPending} onClick={() => close()}>Cancel</Button>
        <Button type="submit" disabled={missingMethod || !account || missingReceipt || insufficient || save.isPending}>{payout ? "Confirm payout" : loan ? "Confirm payment" : title}</Button>
      </div>
    </form>
  </Modal>;
}
