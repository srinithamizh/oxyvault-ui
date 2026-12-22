import DateField from "@/components/DateTimePicker/DateField";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiArchive, FiEdit2, FiFlag, FiMinus, FiPlus } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import Modal from "@/components/Modal/Modal";
import PageHeader from "@/components/PageHeader/PageHeader";
import TextField from "@/components/TextField/TextField";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { refreshFinances } from "@/data/accountSync";
import { ApiError, apiRequest } from "@/services/apiClient/apiClient";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { localDay } from "../ReportsPage/reportDates";

interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline?: string | null;
  archived: boolean;
  version: number;
}
interface Portfolio { liquid: number; reserved: number; goals: Goal[] }
interface Movement { id: string; amount: number; createdAt: string }
type Dialog = { mode: "New Goal"; goal?: undefined } |
  { mode: "Edit Goal" | "Add Savings" | "Release Savings" | "Archive Goal"; goal: Goal };

const path = "/savings-goals";
const cents = (value: number) => Math.round(value * 100);
const difference = (a: number, b: number) => (cents(a) - cents(b)) / 100;
const dateLabel = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("en-IN", { dateStyle: "medium" });

export default function SavingsGoals() {
  const { user } = useAuth();
  const [dialog, open] = useState<Dialog>();
  const portfolio = useQuery({
    queryKey: ["savings-goals", user?.id], meta: { requiresAuth: true },
    queryFn: ({ signal }) => apiRequest<Portfolio>(path, { signal }),
  });
  const data = portfolio.data;
  const free = data ? difference(data.liquid, data.reserved) : 0;
  const active = data?.goals.filter(g => !g.archived) ?? [];
  const archived = data?.goals.filter(g => g.archived) ?? [];
  return <div className="grid min-w-0 grid-cols-1 gap-5 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <PageHeader title="Savings Goals" subtitle="Set aside cash and bank funds for a future purchase or milestone." />
      <div className="ml-auto"><Button icon={FiPlus} mobileIconOnly onClick={() => open({ mode: "New Goal" })}>New Goal</Button></div>
    </div>
    {portfolio.isError && <button className="text-danger" onClick={() => void portfolio.refetch()}>Unable to load goals. Retry</button>}
    {portfolio.isPending && <p role="status">Loading goals…</p>}
    {data && <>
      <Card>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div><dt className="text-xs text-muted">Total set aside</dt><dd className="text-xl font-bold text-success-text">{money(data.reserved)}</dd></div>
          <div><dt className="text-xs text-muted">Unreserved funds</dt><dd className={"text-xl font-bold " + (free < 0 ? "text-danger" : "")}>{money(free)}</dd></div>
          <div><dt className="text-xs text-muted">Goals reached</dt><dd className="text-xl font-bold">{active.filter(g => g.saved >= g.target).length} / {active.length}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-muted">Savings reduce available spending on the dashboard. Account balances stay unchanged. Unreserved funds include money due for upcoming bills.</p>
        {free < 0 && <p role="alert" className="mt-2 text-sm text-danger">Savings exceed cash and bank balances by {money(-free)}. Release savings to cover the shortfall.</p>}
      </Card>
      {!active.length && <Card className="py-10 text-center"><FiFlag className="mx-auto mb-3 text-accent" size={26} />
        <h2>What are you saving for?</h2><p className="mt-2 text-sm text-muted">Create a goal for an emergency fund, a trip or a new home.</p></Card>}
      {active.map(goal => <GoalCard key={goal.id} goal={goal} open={open} />)}
      {archived.length > 0 && <details><summary className="cursor-pointer font-semibold">Archived goals ({archived.length})</summary>
        <div className="mt-3 grid gap-3">{archived.map(goal => <GoalCard key={goal.id} goal={goal} open={open} />)}</div>
      </details>}
    </>}
    {dialog && <GoalDialog dialog={dialog} free={free} close={() => open(undefined)} />}
  </div>;
}

function GoalCard({ goal, open }: { goal: Goal; open: (d: Dialog) => void }) {
  const { user } = useAuth();
  const [expanded, expand] = useState(false);
  const history = useQuery({
    queryKey: ["savings-goals", user?.id, goal.id, goal.version], meta: { requiresAuth: true },
    queryFn: ({ signal }) => apiRequest<Movement[]>(path + "/" + goal.id + "/history", { signal }),
    enabled: expanded,
  });
  const remaining = difference(goal.target, goal.saved);
  const percent = Math.floor(100 * cents(goal.saved) / cents(goal.target));
  const today = new Date();
  const overdue = goal.deadline && goal.deadline < localDay(today.toISOString());
  const end = goal.deadline && new Date(goal.deadline + "T12:00:00");
  const months = end ? 12 * (end.getFullYear() - today.getFullYear()) + end.getMonth() - today.getMonth() + 1 : 0;
  return <Card>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>{goal.name}</h2>
      <span className={"rounded-full px-3 py-1 text-xs font-semibold " + (goal.archived ? "bg-surface-2 text-muted" : !remaining
        ? "bg-success-soft text-success-text" : overdue ? "bg-danger/10 text-danger" : "bg-accent-soft text-accent-dark")}>
        {goal.archived ? "Archived" : !remaining ? "Goal reached" : overdue ? "Overdue" : "In progress"}
      </span>
    </div>
    <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
      <span><strong className="text-lg">{money(goal.saved)}</strong> of {money(goal.target)}</span>
      <strong>{percent}%</strong>
    </div>
    <progress className="my-2 h-2 w-full accent-accent" aria-label={goal.name} max={goal.target} value={goal.saved} />
    {!goal.archived && <p className="text-sm text-muted">{money(remaining)} remaining
      {goal.deadline && " · Due " + dateLabel(goal.deadline)}
      {remaining > 0 && months > 0 && !overdue && " · " + money(Math.ceil(cents(remaining) / months) / 100) + " per month including this month"}
    </p>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <button aria-expanded={expanded} className="text-sm font-semibold text-accent-dark" onClick={() => expand(!expanded)}>
        {expanded ? "Hide history" : "View history"}
      </button>
      {!goal.archived && <div className="ml-auto flex flex-wrap justify-end gap-2">
        {goal.saved === 0 && <Button variant="ghost" icon={FiArchive} mobileIconOnly onClick={() => open({ mode: "Archive Goal", goal })}>Archive Goal</Button>}
        <Button variant="secondary" icon={FiEdit2} mobileIconOnly onClick={() => open({ mode: "Edit Goal", goal })}>Edit Goal</Button>
        {goal.saved > 0 && <Button variant="secondary" icon={FiMinus} mobileIconOnly onClick={() => open({ mode: "Release Savings", goal })}>Release Savings</Button>}
        {remaining > 0 && <Button icon={FiPlus} mobileIconOnly onClick={() => open({ mode: "Add Savings", goal })}>Add Savings</Button>}
      </div>}
    </div>
    {expanded && <div className="mt-4 border-t border-border pt-2 text-sm">
      {history.isError ? <button onClick={() => void history.refetch()}>Unable to load history. Retry</button>
        : history.isPending ? "Loading…" : !history.data.length ? "No savings activity yet."
        : history.data.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
          <div>{row.amount > 0 ? "Added" : "Released"}<p className="text-xs text-muted">{new Date(row.createdAt).toLocaleString("en-IN")}</p></div>
          <strong className={row.amount > 0 ? "text-success-text" : "text-danger"}>{money(row.amount)}</strong>
        </div>)}
    </div>}
  </Card>;
}

function GoalDialog({ dialog, free, close }: { dialog: Dialog; free: number; close: () => void }) {
  const { mode, goal } = dialog;
  const { user } = useAuth();
  const client = useQueryClient();
  const [name, setName] = useState(goal?.name ?? "");
  const [deadline, setDeadline] = useState(goal?.deadline ?? "");
  const [value, setValue] = useState(mode === "Edit Goal" ? String(goal.target) : "");
  const withdraw = mode === "Release Savings";
  const archive = mode === "Archive Goal";
  const details = mode === "New Goal" || mode === "Edit Goal";
  const amount = Number(value);
  const max = goal && !details ? withdraw ? goal.saved : Math.max(0, Math.min(free, difference(goal.target, goal.saved))) : undefined;
  const save = useMutation({
    mutationFn: async () => {
      const url = goal ? path + "/" + goal.id : path;
      const query = goal ? { version: String(goal.version) } : undefined;
      if (details) return apiRequest(url, { method: goal ? "PUT" : "POST", query, body: { name: name.trim(), target: amount, deadline: deadline || null } });
      if (archive) return apiRequest(url + "/archive", { method: "POST", query });
      return apiRequest(url + "/movements", { method: "POST", query, body: { amount, withdraw } });
    },
    onSuccess: () => {
      close();
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: ["savings-goals", user!.id] }));
    },
    onError: () => void client.invalidateQueries({ queryKey: ["savings-goals", user!.id] }),
  });
  return <Modal title={mode + (!details && goal ? " · " + goal.name : "")} onClose={() => { if (!save.isPending) close(); }}>
    <form className="grid min-w-0 grid-cols-1 gap-4" onSubmit={e => { e.preventDefault(); if (!save.isPending) save.mutate(); }}>
      {details && <TextField label="Goal name" required maxLength={100} value={name} placeholder="Emergency fund" onChange={e => setName(e.target.value)} />}
      {archive ? <p>Archive this goal? Its savings history will remain available.</p> :
        <TextField label={details ? "Target amount (₹)" : "Amount (₹)"} type="number" step="0.01" required
          min={details && goal?.saved ? goal.saved : 0.01} max={max} value={value} onChange={e => setValue(e.target.value)} />}
      {details && <DateField label="Deadline (optional)" type="date" min="1900-01-01" max="9999-12-31" value={deadline} onChange={next => setDeadline(next)} />}
      {!archive && goal && max !== undefined && <div className="rounded-xl bg-accent-soft p-3 text-sm">
        <p>Saved now · {money(goal.saved)}</p>
        <p>Unreserved funds · {money(free)}</p>
        {max > 0 ? <button className="mt-2 font-semibold text-accent-dark" type="button" onClick={() => setValue(String(max))}>Use maximum · {money(max)}</button>
          : <p className="text-danger">No unreserved funds available.</p>}
        {amount > 0 && amount <= max && <p className="mt-2 font-semibold">Saved after this change · {money(difference(goal.saved, withdraw ? amount : -amount))}</p>}
        {withdraw && <p className="mt-2">Release all savings before archiving this goal.</p>}
      </div>}
      {save.isError && <p role="alert" className="text-danger">{save.error instanceof ApiError && save.error.status === 409
        ? "The goal or balance changed. Reopen this form to review the latest amounts." : "Could not confirm this change. Check the goal before retrying."}</p>}
      <div className="modal-actions">
        <Button variant="secondary" disabled={save.isPending} onClick={close}>Cancel</Button>
        <Button type="submit" disabled={save.isPending || (details && !name.trim()) || (!archive && max === 0)}>
          {details ? "Save Goal" : mode}
        </Button>
      </div>
    </form>
  </Modal>;
}
