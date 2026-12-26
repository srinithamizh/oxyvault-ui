import { expireInactiveFinances } from "@/data/queryClient";
import DateField from "@/components/DateTimePicker/DateField";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Button from "@/components/Button/Button";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import TextField from "@/components/TextField/TextField";
import Modal from "@/components/Modal/Modal";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import { apiRequest } from "@/services/apiClient/apiClient";
import { formatCurrency } from "@/utils/formatCurrency/formatCurrency";
import { getInvestments, getLoans, today, usesReceipt } from "../LendingPage/loans";
import { actions, days, failureText, type Action, type Schedule } from "./schedules";
import { usePayment } from "./PaymentFields";

const frequencies = { ONCE: "Once", DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly", YEARLY: "Yearly" };
const options = (items: Record<string, string>) => Object.entries(items).map(([value, label]) => ({ value, label }));

export default function ScheduleForm({ close, schedule }: { close: () => void; schedule?: Schedule }) {
  const plan = schedule?.plan;
  const automatic = schedule?.automatic;
  const initialSelection = plan?.loanId ?? plan?.categoryId ?? "";
  const { user } = useAuth();
  const client = useQueryClient();
  const { categories, error: categoryError } = useTransactionCategories();
  const [action, setAction] = useState<Action>(plan?.action ?? "EXPENSE");
  const [selection, setSelection] = useState(initialSelection);
  const [frequency, setFrequency] = useState(plan?.frequency ?? "ONCE");
  const [weekdays, setWeekdays] = useState(plan?.weekdays ?? 0);
  const [start, setStart] = useState(() => schedule?.dueDate ?? plan?.startDate ?? today());
  const zone = plan?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const linked = action !== "EXPENSE" && action !== "INCOME";
  const payout = action === "PAYOUT";
  const payment = usePayment(linked, plan?.sourceId, plan?.paymentId ?? "");
  const investment = payout || action === "CONTRIBUTION";
  const loans = useQuery({ queryKey: [investment ? "investments" : "loans", user?.id], queryFn: investment ? getInvestments : getLoans, enabled: linked && !automatic, meta: { requiresAuth: true } });
  const eligible = (loans.data ?? []).filter(l => {
    if (l.outstanding <= 0) return false;
    if (action === "REPAYMENT") return !l.kind || l.kind === "DEBIT";
    if (payout) return !!l.kind && l.kind !== "DEBIT";
    return (l.kind === "RD" || l.kind === "SIP" || l.kind === "CHIT") && l.payments.length + 1 < (l.contributionCount ?? 0);
  });
  const loan = linked ? eligible.find(l => l.id === selection) : undefined;
  const next = loan?.installments.find(i => !i.paidOn);
  const needsAmount = !linked || (action === "REPAYMENT" && !next) || loan?.kind === "CHIT" || (payout && usesReceipt(loan?.kind));
  const needsInterest = (action === "REPAYMENT" && !next) || (payout && !usesReceipt(loan?.kind));
  const choices = linked ? eligible.map(l => ({ value: l.id, label: l.name + " · " + (l.provider || l.direction) }))
    : categories.filter(c => c.type === action.toLowerCase()).map(c => ({ value: c.id, label: c.name }));
  const save = useMutation({
    mutationFn: (body: object) => schedule
      ? apiRequest("/schedules/" + schedule.id, { method: "PUT", body: { runId: schedule.runId, plan: body } })
      : apiRequest("/schedules", { method: "POST", body }),
    onSuccess: () => {
      if (user) expireInactiveFinances(client, user.id);
      void client.invalidateQueries({ queryKey: ["schedules", user?.id] });
      close();
    },
  });
  const valid = payment.valid && (automatic || choices.some(c => c.value === selection)) && (frequency !== "WEEKLY" || weekdays !== 0);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || save.isPending) return;
    const fields = new FormData(event.currentTarget);
    if (automatic && plan) {
      save.mutate({ ...plan, ...payment.fields, startDate: start, localTime: fields.get("time") });
      return;
    }
    save.mutate({
      action, name: String(fields.get("name")).trim(), ...payment.fields,
      categoryId: linked ? undefined : selection, loanId: loan?.id,
      amount: needsAmount ? fields.get("amount") : undefined,
      interest: needsInterest ? fields.get("interest") : undefined,
      startDate: start, localTime: fields.get("time"), timeZone: zone, frequency,
      everyN: Number(fields.get("interval") || 1), weekdays: frequency === "WEEKLY" ? weekdays : 0,
      endDate: fields.get("end") || undefined,
    });
  }
  const unchanged = plan?.action === action && initialSelection === selection;
  return <Modal title={schedule ? "Edit schedule" : "Add schedule"} description="Log transactions automatically in OxyVault. No bank transfer is made." onClose={() => { if (!save.isPending) close(); }}>
    <form onSubmit={submit} className="flex flex-col">
      <div className="space-y-4 pb-3">
        {automatic && plan ? <div className="rounded-xl bg-accent-soft p-3 text-sm">
          <h3>{plan.name}</h3>
          <p className="mt-1">The linked plan sets the amount and frequency. Changing the next date only moves this occurrence.</p>
        </div> : <>
          <DropdownSelect label="Transaction type" placeholder="Choose type" value={action} options={options(actions).map(option => ({
              ...option, labelClassName: option.value === "EXPENSE" ? "text-danger" : option.value === "INCOME" ? "text-success-text" : undefined,
            }))}
            onChange={value => { if (value) { setAction(value as Action); setSelection(""); setFrequency("ONCE"); } }} />
          <DropdownSelect label={investment ? "Investment" : linked ? "Credit or debit" : "Category"} value={selection} options={choices}
            placeholder={investment ? "Choose investment" : linked ? "Choose credit or debit" : "Choose category"} onChange={id => {
              setSelection(id);
              const item = eligible.find(l => l.id === id);
              if (!linked || !item) return;
              const emi = item.installments.find(i => !i.paidOn);
              const due = payout && !usesReceipt(item.kind) ? item.maturityDate : emi?.dueDate;
              if (due) setStart(due < today() ? today() : due);
              if (!payout) setFrequency(emi ? "MONTHLY" : item.frequency || "ONCE");
            }} />
          {!choices.length && <p className="text-sm text-muted">{linked
            ? loans.isLoading ? "Loading…" : loans.isError ? "Could not load records." : investment ? "No eligible investments." : "No eligible credits or debits."
            : categoryError ? "Could not load categories." : "Add a matching category in Settings first."}</p>}
          <TextField label="Description" name="name" key={linked ? action + selection : action} required maxLength={100}
            defaultValue={unchanged ? plan.name : loan ? loan.name + " · " + actions[action] : ""} />
          {loan && <p className="rounded-xl bg-accent-soft p-3 text-sm">
            {next ? "Each run posts the next unpaid instalment. Next EMI " + formatCurrency(next.principal + next.interest)
              : payout ? "Principal so far " + formatCurrency(loan.outstanding) + ". All contributions must be complete before payout."
              : loan.kind === "RD" || loan.kind === "SIP" ? "Each contribution " + formatCurrency(loan.firstContribution ?? 0)
              : loan.kind === "CHIT" ? "Each run uses the contribution amount below."
              : "Remaining principal " + formatCurrency(loan.outstanding)}
          </p>}
          <div key={action + selection + "-amounts"} className="grid gap-4 sm:grid-cols-2">
            {needsAmount && <TextField label={payout ? "Actual receipt (₹)" : action === "REPAYMENT" ? "Principal per payment (₹)" : "Amount (₹)"}
              name="amount" defaultValue={unchanged ? plan.amount : undefined} type="number" step="0.01" min="0.01" required />}
            {!payout && <DropdownSelect label="Repeat" value={frequency} placeholder="Choose frequency" options={options(frequencies)}
              onChange={v => setFrequency(v || "ONCE")} />}
            {needsInterest && <TextField label="Interest per payment (₹)" name="interest" type="number" required step="0.01" min="0" key={loan?.id} defaultValue={(unchanged ? plan.interest : undefined) ?? loan?.expectedInterest ?? 0} />}
            {frequency !== "ONCE" && <TextField label={"Every N " + ({ DAILY: "days", WEEKLY: "weeks", MONTHLY: "months", YEARLY: "years" }[frequency])}
              type="number" name="interval" defaultValue={plan?.everyN ?? 1} min="1" max="365" required />}
          </div>
        </>}
        {payment.controls}
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 border-t border-border pt-4">
          <DateField label={schedule ? "Next date" : "Start date"} type="date" min={payout && !usesReceipt(loan?.kind) && loan?.maturityDate && loan.maturityDate > today() ? loan.maturityDate : today()}
            required value={start} onChange={next => setStart(next)} />
          <TextField label="Time" name="time" type="time" defaultValue={plan?.localTime?.slice(0, 5)} required />
        </div>
        {!automatic && frequency === "WEEKLY" && <fieldset><legend className="mb-2 text-xs font-semibold text-muted">Repeat on</legend>
          <div className="flex flex-wrap gap-2">{days.map((day, i) => <button type="button" key={day}
            aria-pressed={!!(weekdays & (1 << i))} onClick={() => setWeekdays(weekdays ^ (1 << i))}
            className="rounded-lg border border-border px-2 py-2 text-sm aria-pressed:bg-accent aria-pressed:text-white">{day}</button>)}</div>
        </fieldset>}
        {!automatic && frequency !== "ONCE" && <DateField defaultValue={plan?.endDate ?? ""} label="End date (optional)" name="end" type="date" min={start} />}
      </div>
      {save.isError && <p role="alert" className="text-danger">{failureText(save.error)}</p>}
      <div className="modal-actions">
        <Button variant="ghost" disabled={save.isPending} onClick={close}>Cancel</Button>
        <Button type="submit" disabled={!valid || save.isPending}>{schedule ? "Save changes" : "Save schedule"}</Button>
      </div>
    </form>
  </Modal>;
}
