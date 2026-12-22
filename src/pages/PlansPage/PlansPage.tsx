import DateField from "@/components/DateTimePicker/DateField";
import PlanStatus from "./PlanStatus";
import { itemHistory } from "./itemHistory";
import PlanActions from "./PlanActions";
import PlanDownload from "./PlanDownload";
import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiChevronDown, FiArrowDownLeft, FiArrowUpRight, FiDownload, FiUpload, FiArrowLeft, FiChevronRight, FiFolder, FiPlus } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import Modal from "@/components/Modal/Modal";
import PageHeader from "@/components/PageHeader/PageHeader";
import TextField from "@/components/TextField/TextField";
import SegmentedControl from "@/components/SegmentedControl/SegmentedControl";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { useSources } from "@/hooks/useSources/useSources";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import { refreshFinances } from "@/data/accountSync";
import { apiRequest } from "@/services/apiClient/apiClient";
import { localDay } from "../ReportsPage/reportDates";

export interface Plan {
  status: "ACTIVE" | "COMPLETED" | "CANCELLED";
  closedAt: string | null;
  id: string;
  name: string;
  incomeReceived: number;
  expensePaid: number;
  toReceive: number;
  toPay: number;
}
export interface Item {
  id: string;
  title: string;
  kind: "INCOME" | "EXPENSE";
  total: number;
  remaining: number;
  quote: number;
  netPaid: number;
  refundDue: number;
  adjustments: { id: string; createdAt: string; previous: number; revised: number }[];
  dueDate?: string;
  entries: { kind: "INCOME" | "EXPENSE"; id: string; description: string; amount: number; source: string; category: string; createdAt: string }[];
}

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const date = (value: string) => new Date(value).toLocaleDateString("en-GB", { dateStyle: "medium" });
type Dialog = "plan" | "item" | Item;

export default function PlansPage() {
  const [params, setParams] = useSearchParams();
  const id = params.get("plan");
  return <PlanView key={id} id={id} open={plan => setParams({ plan })} />;
}

function PlanView({ id, open }: { id: string | null; open: (id: string) => void }) {
  const { user } = useAuth();
  const [dialog, setDialog] = useState<Dialog>();
  const plans = useQuery({
    queryKey: ["plans", user?.id],
    queryFn: () => apiRequest<Plan[]>("/plans", { auth: true }),
    meta: { requiresAuth: true },
  });
  const plan = plans.data?.find(p => p.id === id);
  const details = useQuery({
    queryKey: ["plans", user?.id, id],
    enabled: !!plan,
    queryFn: () => apiRequest<Item[]>(`/plans/${id}`, { auth: true }),
    meta: { requiresAuth: true },
  });
  const query = plan ? details : plans;
  const closed = !!plan && plan.status !== "ACTIVE";
  return (
    <div className="flex flex-col gap-5 [overflow-wrap:anywhere]">
      {id && <Link to="/plans" className="inline-flex w-fit items-center gap-2 text-sm text-accent-dark"><FiArrowLeft /> Expense Plans</Link>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader title={plan?.name ?? "Expense Plans"} subtitle={plan
          ? "Only recorded payments and receipts appear in Reports."
          : "Group income, expenses and upcoming payments by event or project."} />
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          {plan && <PlanStatus key={plan.status} plan={plan} />}
          {plan && <PlanActions key={plan.status + "-actions"} plan={plan} detail />}
          {plan && <PlanDownload id={plan.id} name={plan.name} status={plan.status} />}
          {!closed && <Button mobileIconOnly icon={FiPlus} onClick={() => setDialog(plan ? "item" : "plan")}>
            {plan ? "Add item" : "New plan"}
          </Button>}
        </div>
      </div>
      {query.isError ? <Button variant="secondary" onClick={() => void query.refetch()}>Unable to load. Retry</Button>
        : query.isPending ? <p role="status">Loading…</p>
        : id && !plan ? <p>Plan unavailable.</p>
        : plan ? <PlanDetails plan={plan} items={details.data ?? []} addPayment={setDialog} />
        : <div className="grid grid-cols-1 gap-3">
          {plans.data?.map(p => <PlanRow key={p.id} plan={p} />)}
          {!plans.data?.length && <Card className="col-span-full text-center text-sm text-muted">Create your first plan, such as Marriage Expense, to track payments together.</Card>}
        </div>}
      {dialog && !closed && <PlanDialog key={id} mode={dialog} plan={plan} onClose={() => setDialog(undefined)}
        onCreated={open} />}
    </div>
  );
}

function metricLabel(plan: Plan, key: keyof Plan, label: string) {
  if (plan.status === "ACTIVE") return label;
  if (key === "toPay") return "Unpaid at close";
  if (key === "toReceive") return "Unreceived at close";
  return label;
}

const metrics = [
  { key: "incomeReceived", label: "Income Received", icon: FiArrowDownLeft, tone: "text-success-text" },
  { key: "expensePaid", label: "Expense Paid", icon: FiArrowUpRight, tone: "text-danger" },
  { key: "toReceive", label: "To Receive", icon: FiDownload, tone: "text-success-text" },
  { key: "toPay", label: "To Pay", icon: FiUpload, tone: "text-danger" },
] as const;

function PlanRow({ plan }: { plan: Plan }) {
  return (
    <div className="@container">
      <Card className="relative grid grid-cols-[1fr_auto] items-center gap-4 max-[520px]:p-4 @min-[800px]:grid-cols-[1fr_3fr_auto]">
        <h2 className="flex items-center gap-3 font-semibold">
          <FiFolder aria-hidden="true" className="shrink-0 text-accent-dark" size={22} />
          <Link className="min-w-0 after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2"
            to={`?plan=${plan.id}`}>{plan.name}
            {plan.status !== "ACTIVE" && <span className="mt-1 block text-xs font-medium text-muted">
              {plan.status === "COMPLETED" ? "Completed" : "Cancelled"}
            </span>}
          </Link>
        </h2>
        <dl className="col-span-full row-start-2 grid grid-cols-2 gap-4 border-t border-border pt-4 @min-[560px]:grid-cols-4 @min-[800px]:col-span-1 @min-[800px]:row-start-auto @min-[800px]:border-t-0 @min-[800px]:pt-0">
          {metrics.map(({ key, label, icon: Icon, tone }) => (
            <div key={key}>
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <Icon aria-hidden="true" size={16} className={`shrink-0 ${tone}`} />
                {metricLabel(plan, key, label)}
              </dt>
              <dd className={`mt-1 text-sm font-bold tabular-nums ${tone}`}>{money.format(plan[key])}</dd>
            </div>
          ))}
        </dl>
        <div className="flex items-center gap-1">
          <PlanActions plan={plan} />
          <FiChevronRight aria-hidden="true" className="text-muted" />
        </div>
      </Card>
    </div>
  );
}

function PlanDetails({ plan, items, addPayment }: { plan: Plan; items: Item[]; addPayment: (item: Item) => void }) {
  const today = localDay(new Date().toISOString());
  const closed = plan.status !== "ACTIVE";
  return <>
    {closed && <p className="rounded-xl bg-accent-soft p-3 text-sm text-accent-dark">
      <strong>{plan.status === "COMPLETED" ? "Completed" : "Cancelled"}{plan.closedAt && " · " + date(plan.closedAt)}</strong>
      {" "}Plan closed. Outstanding amounts are shown as of closure. Reopen to make changes.
    </p>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(({ key, label, icon: Icon, tone }) =>
        <Card key={key} className="max-[520px]:p-3">
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Icon aria-hidden="true" size={16} className={`shrink-0 ${tone}`} />
            {metricLabel(plan, key, label)}
          </div>
          <div className={`mt-2 font-bold tabular-nums ${tone}`}>{money.format(plan[key])}</div>
        </Card>)}
    </div>
    {!items.length && <Card className="text-center text-sm text-muted">{closed ? "No items recorded." : "Add income or an expense to start this plan."}</Card>}
    <div className="grid grid-cols-1 gap-4">
      {items.map(item => <ItemCard key={item.id + plan.status} closed={closed} item={item} planId={plan.id} today={today} onPay={() => addPayment(item)} />)}
    </div>
  </>;
}

const compactMoney = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 });

function ItemCard({ item, planId, today, onPay, closed }: { closed: boolean; item: Item; planId: string; today: string; onPay: () => void }) {
  const income = item.kind === "INCOME";
  const Arrow = income ? FiArrowDownLeft : FiArrowUpRight;
  const [adjusting, setAdjusting] = useState(false);
  const refund = item.refundDue > 0;
  const paid = item.netPaid;
  const pending = item.remaining > 0;
  const [expanded, setExpanded] = useState(false);
  const history = itemHistory(item);
  const historyId = "payments-" + item.id;
  const categories = [...new Set(item.entries.filter(entry => entry.kind === item.kind).map(entry => entry.category))];
  return (
    <Card className="flex flex-col gap-4 max-[420px]:p-4">
      <div className="relative flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${
              income ? "bg-success-soft text-success-text" : "bg-danger-soft text-danger"
            }`}>
              <Arrow size={22} aria-hidden="true" />
              <span className="sr-only">{income ? "Income" : "Expense"}</span>
            </span>
            <div className="min-w-0">
              <h2 className="min-w-0 text-lg font-bold">
                <button type="button" aria-expanded={expanded} aria-controls={historyId}
                  className="cursor-pointer text-left after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2"
                  onClick={() => setExpanded(value => !value)}>
                  {item.title}
                </button>
              </h2>
              {categories.length > 0 && <p className="text-xs text-muted">{categories.join(" · ")}</p>}
            </div>
          </div>
          <span className={`ml-auto shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
            pending || refund ? "bg-accent-soft text-accent-dark" : "bg-success-soft text-success-text"
          }`}>
            {refund ? "Refund due" : pending ? (closed ? "Open at close" : "Pending") : "Settled"}
          </span>
          <FiChevronDown aria-hidden="true" className={`pointer-events-none shrink-0 text-muted transition-transform ${expanded ? "rotate-180" : ""}`} />
        </div>
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-fg/5 p-3 text-xs tabular-nums">
          <div><dt className="text-muted">Total</dt><dd className="mt-1 text-base font-bold">{compactMoney.format(item.total)}</dd></div>
          <div><dt className="text-muted">{income ? "Received" : "Net paid"}</dt><dd className="mt-1 text-base font-bold text-success-text">{compactMoney.format(paid)}</dd></div>
          <div><dt className="text-muted">{refund ? "Refund due" : "Due"}</dt><dd className="mt-1 text-base font-bold text-danger">{compactMoney.format(refund ? item.refundDue : item.remaining)}</dd></div>
        </dl>
        {item.total !== item.quote && <p className="text-xs text-muted">Original quote: {money.format(item.quote)}</p>}
        {!closed && pending && item.dueDate && <p className={item.dueDate < today ? "text-sm text-danger" : "text-sm text-muted"}>
          {item.dueDate < today ? "Overdue" : "Due"} · {date(item.dueDate + "T00:00:00")}
        </p>}
      </div>
      <div id={historyId} hidden={!expanded} className="space-y-4">
        <h3 className="text-sm font-semibold">Payment history</h3>
        {!history.length && <p className="text-sm text-muted">No payments or adjustments yet.</p>}
        {history.map(entry => {
          if ("revised" in entry) return (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
              <div>
                <strong className="text-accent-dark">Final cost adjusted</strong>
                <p className="text-xs text-muted"><time dateTime={entry.createdAt}>{date(entry.createdAt)}</time> · No money moved</p>
              </div>
              <span className="tabular-nums">{money.format(entry.previous)} → <strong>{money.format(entry.revised)}</strong></span>
            </div>
          );
          const isRefund = entry.kind !== item.kind;
          const EntryArrow = entry.kind === "INCOME" ? FiArrowDownLeft : FiArrowUpRight;
          return (
          <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
            <div className="min-w-0">
              <strong className={isRefund ? "text-success-text" : undefined}>
                {isRefund ? "Refund received" : income ? "Income received" : "Payment"}
              </strong>
              <p className="text-xs text-muted"><time dateTime={entry.createdAt}>{date(entry.createdAt)}</time> · {entry.source}</p>
              {(isRefund || categories.length > 1) && <p className="text-xs text-muted">{entry.category}</p>}
            </div>
            <strong className={`flex items-center gap-1 tabular-nums ${entry.kind === "INCOME" ? "text-success-text" : "text-danger"}`}>
              {money.format(entry.amount)} <EntryArrow aria-hidden="true" />
            </strong>
          </div>
          );
        })}
        {!closed && <div className="flex flex-wrap gap-2">
          {!income && <Button variant="secondary" className="grow" onClick={() => setAdjusting(true)}>Adjust final cost</Button>}
          {(pending || refund) && <Button className="grow" onClick={onPay}>{refund ? "Record refund" : "Add payment"}</Button>}
        </div>}
      </div>
      {adjusting && <CostDialog key={item.total + ":" + paid} item={item} planId={planId} close={() => setAdjusting(false)} />}
    </Card>
  );
}

function CostDialog({ item, planId, close }: { item: Item; planId: string; close: () => void }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [value, setValue] = useState(item.total.toFixed(2));
  const cost = Number(value);
  const delta = (Math.round(cost * 100) - Math.round(item.netPaid * 100)) / 100;
  const invalid = !value || cost < 0 || cost > item.quote || cost === item.total;
  const save = useMutation({
    mutationFn: () => apiRequest(`/plans/${planId}/items/${item.id}/final-total`, {
      method: "POST", body: { finalTotal: cost, expectedTotal: item.total, expectedPaid: item.netPaid },
    }),
    onSuccess: () => {
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: ["plans", user!.id] }));
      close();
    },
  });
  return <Modal title={"Adjust final cost · " + item.title} onClose={() => { if (!save.isPending) close(); }}>
    <form className="flex flex-col gap-4 text-sm" onSubmit={event => {
      event.preventDefault();
      if (!invalid && !save.isPending) save.mutate();
    }}>
      <p>Original quote: {money.format(item.quote)} · Net paid: {money.format(item.netPaid)}</p>
      <TextField label="Final vendor cost" type="number" required min="0" max={item.quote} step="0.01"
        inputMode="decimal" value={value} onChange={event => setValue(event.target.value)}
        error={cost > item.quote ? "Final cost cannot exceed the original quote." : undefined} />
      {item.netPaid <= item.quote && <Button variant="secondary" onClick={() => setValue(item.netPaid.toFixed(2))}>Use amount already paid</Button>}
      {value && cost >= 0 && cost <= item.quote && <p aria-live="polite" className="rounded-xl bg-accent-soft p-3">
        {delta < 0 ? "Refund due: " + money.format(-delta) : delta > 0 ? "Still to pay: " + money.format(delta) : "Settled · Nothing left to pay"}
      </p>}
      <p className="text-muted">Saving changes only the final cost. Record any refund separately when the vendor returns the money.</p>
      {save.error && <p role="alert" className="text-danger">{save.error.message}</p>}
      <div className="modal-actions">
        <Button variant="secondary" disabled={save.isPending} onClick={close}>Cancel</Button>
        <Button type="submit" disabled={invalid || save.isPending}>Save final cost</Button>
      </div>
    </form>
  </Modal>;
}

interface DialogProps {
  mode: Dialog;
  plan?: Plan;
  onClose: () => void;
  onCreated: (id: string) => void;
}

function PlanDialog({ mode, plan, onClose, onCreated }: DialogProps) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { user } = useAuth();
  const { sources } = useSources();
  const { methods } = usePaymentMethods();
  const { categories } = useTransactionCategories();
  const item = typeof mode === "object" ? mode : undefined;
  const refund = !!item && item.refundDue > 0;
  const outstanding = item ? (refund ? item.refundDue : item.remaining) : 0;
  const [kind, setKind] = useState<Item["kind"]>(refund ? "INCOME" : item?.kind ?? "EXPENSE");
  const [sourceId, setSource] = useState("");
  const [paymentId, setPayment] = useState("");
  const [chosenCategory, setCategory] = useState<string>();
  const availableCategories = categories.filter(c => c.type === kind.toLowerCase());
  // Plan entries are newest first. Leave ambiguous names for the user to choose.
  const previous = availableCategories.filter(c => c.name === item?.entries.find(entry => entry.kind === kind)?.category);
  const categoryId = chosenCategory ?? (previous.length === 1 ? previous[0].id : "");
  const [total, setTotal] = useState("");
  const [advance, setAdvance] = useState("");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [paymentAmount, setPaymentAmount] = useState(outstanding.toFixed(2));
  const amount = Number(item ? paymentAmount : advance);
  const invalidPayment = !!item && (amount <= 0 || amount > outstanding);
  const source = sources.find(s => s.id === sourceId);
  const cash = source?.type === "cash";
  const income = kind === "INCOME";
  const remaining = (Math.round((item ? outstanding : Number(total)) * 100) - Math.round(amount * 100)) / 100;
  const insufficient = !!source && !income && amount > source.balance;
  const Arrow = income ? FiArrowDownLeft : FiArrowUpRight;
  const save = useMutation({
    mutationFn: async () => {
      if (mode === "plan") {
        return apiRequest<Plan>("/plans", { auth: true, method: "POST", body: { name: title.trim() } });
      }
      if (!plan) throw new Error("Plan unavailable.");
      const posting = { amount, categoryId, sourceId, paymentId: cash ? undefined : paymentId };
      await apiRequest(`/plans/${plan.id}/items${item ? "/" + item.id + (refund ? "/refund" : "/settle") : ""}`, {
        auth: true, method: "POST",
        body: item ? { ...posting, expectedRemaining: outstanding } : { title: title.trim(), kind, total: Number(total), dueDate: remaining > 0 && dueDate ? dueDate : undefined,
          advance: amount > 0 ? posting : undefined },
      });
    },
    onSuccess: created => {
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: ["plans", user!.id] }));
      onClose();
      if (created) onCreated(created.id);
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!save.isPending && !insufficient && !invalidPayment) save.mutate();
  }
  const options = (rows: { id: string; name: string }[]) => rows.map(r => ({ value: r.id, label: r.name }));
  const close = () => { if (!save.isPending) onClose(); };
  return <Modal title={item ? (refund ? "Record refund · " : "Add payment · ") + item.title : mode === "plan" ? "New expense plan" : "Add item"} onClose={close}>
    <form onSubmit={submit} className="flex flex-col gap-4">
      {!item && <TextField label={mode === "plan" ? "Plan name" : "Title"} required maxLength={mode === "plan" ? 100 : 200}
        value={title} onChange={e => setTitle(e.target.value)} placeholder={mode === "plan" ? "Marriage Expense" : "Catering"} />}
      {mode === "item" && <>
        <SegmentedControl<Item["kind"]> label="Type" name="kind" value={kind} onChange={value => { setKind(value); setCategory(""); }}
          options={[{ value: "EXPENSE", label: "Expense", tone: "expense" }, { value: "INCOME", label: "Income", tone: "income" }]} />
        <div className="grid grid-cols-2 gap-3 max-[520px]:grid-cols-1">
          <TextField label="Total amount" type="number" inputMode="decimal" required min="0.01" step="0.01"
            value={total} onChange={e => setTotal(e.target.value)} />
          <TextField label={income ? "Received now" : "Paid now / advance"} type="number" inputMode="decimal" min="0" step="0.01"
            max={total || undefined} value={advance} placeholder="0.00" onChange={e => setAdvance(e.target.value)} />
        </div>
        {remaining > 0 && <>
          <DateField label="Due date (optional)" type="date" value={dueDate} onChange={next => setDueDate(next)} />
          <p className="text-sm text-muted">{money.format(remaining)} outstanding. The due date won’t post a transaction. Select Add payment when {income ? "received" : "paid"}.</p>
        </>}
      </>}
      {item && <>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>{refund ? "Refund due" : "Amount due"}: <strong>{money.format(outstanding)}</strong></span>
          <Button variant="ghost" onClick={() => setPaymentAmount(outstanding.toFixed(2))}>Use full amount</Button>
        </div>
        <TextField label={refund ? "Refund received" : "Payment amount"} type="number" inputMode="decimal" min="0.01" max={outstanding}
          step="0.01" required value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)}
          error={amount > outstanding ? "Amount cannot exceed the outstanding balance." : undefined} />
        {!invalidPayment && <p aria-live="polite" className="text-sm text-muted">
          {refund ? "Refund still due" : "Remaining after payment"}: <strong>{money.format(remaining)}</strong>
        </p>}
      </>}
      {(item || amount > 0) && <>
        {!invalidPayment && <p className={`flex items-center gap-2 rounded-xl p-3 text-sm font-semibold ${income ? "bg-success-soft text-success-text" : "bg-danger-soft text-danger"}`}>
          <Arrow aria-hidden="true" className="shrink-0" />
          Creates one {income ? "income" : "expense"} transaction for {money.format(amount)}.
        </p>}
        <DropdownSelect label="Source" placeholder="Choose source" value={sourceId} required options={options(sources)}
          onChange={id => { setSource(id); setPayment(""); }} />
        {source && <div aria-live="polite" className="-mt-2 space-y-1 text-xs tabular-nums text-muted">
          <p>{t("reports.form.sourceBalance", { amount: money.format(source.balance) })}</p>
          {insufficient
            ? <p role="alert" className="text-danger">{t("reports.form.amountExceedsBalance")}</p>
            : !invalidPayment && <p>Balance after transaction: {money.format(source.balance + (income ? amount : -amount))}</p>}
        </div>}
        <div className="grid grid-cols-2 gap-3 max-[520px]:grid-cols-1">
          {cash ? <TextField label="Payment method" value="Cash" readOnly /> :
            <DropdownSelect label="Payment method" placeholder="Choose method" value={paymentId} required onChange={setPayment} options={options(methods)} />}
          <DropdownSelect label="Category" placeholder="Choose category" value={categoryId} required onChange={setCategory}
            options={options(availableCategories)} />
        </div>
      </>}
      {save.error && <p role="alert" className="text-sm text-danger">{save.error.message}</p>}
      <div className="modal-actions">
        <Button variant="secondary" onClick={close} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending || invalidPayment || (!item && !title.trim()) || (amount > 0 && (!source || insufficient || !categoryId || (!cash && !paymentId)))}>
          {refund ? "Confirm refund" : item ? "Confirm payment" : mode === "plan" ? "Create plan" : "Save item"}
        </Button>
      </div>
    </form>
  </Modal>;
}
