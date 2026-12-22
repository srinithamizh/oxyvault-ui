import DateField from "@/components/DateTimePicker/DateField";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FiEdit2, FiPlus } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import Modal from "@/components/Modal/Modal";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import TextField from "@/components/TextField/TextField";
import PageHeader from "@/components/PageHeader/PageHeader";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import { refreshFinances } from "@/data/accountSync";
import { apiRequest } from "@/services/apiClient/apiClient";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";
import { currentMonth } from "../ReportsPage/reportDates";
import { type Budget, progress, useBudgets } from "./budget";

export default function Budgets() {
  const [month, setMonth] = useState(currentMonth().from.slice(0, 7));
  const query = useBudgets(month);
  const [editing, edit] = useState<Budget | "new">();
  return <div className="grid min-w-0 grid-cols-1 gap-5 [overflow-wrap:anywhere]">
    <PageHeader title="Budgets" subtitle="Set monthly limits for all expenses or individual categories. Limits repeat until changed." />
    <div className="flex flex-wrap items-end justify-between gap-3">
      <DateField type="month" label="Budget month" min="1900-01" max="9999-12" value={month}
        required onChange={setMonth} />
      <div className="ml-auto"><Button icon={FiPlus} mobileIconOnly disabled={!query.isSuccess} onClick={() => edit("new")}>Add budget</Button></div>
    </div>
    {query.isError ? <button onClick={() => void query.refetch()}>Unable to load budgets. Retry</button>
      : query.isPending ? <p>Loading…</p> : !query.data.length ? <Card>No budgets for this month yet.</Card>
      : query.data.map(row => {
        const { limit, remaining, percent } = progress(row);
        const color = percent >= 100 ? "text-danger" : percent >= 80 ? "text-amber-600" : "text-success-text";
        return <Card key={row.scope}>
          <div className="flex items-center justify-between gap-2">
            <h2>{row.name}</h2>
            <button className="p-2 text-muted" aria-label={"Edit " + row.name} onClick={() => edit(row)}><FiEdit2 /></button>
          </div>
          <div className="my-3 flex flex-wrap justify-between gap-2 text-sm">
            <span><strong>{money(row.spent)}</strong> of {money(limit)}</span>
            <strong className={color}>{percent}% used · {money(Math.abs(remaining))} {remaining < 0 ? "over" : "left"}</strong>
          </div>
          <progress aria-label={row.name} className={"h-2 w-full rounded-full " + (percent >= 100 ? "accent-red-500" : percent >= 80 ? "accent-amber-500" : "accent-emerald-500")} max={100} value={Math.min(percent, 100)} />
          <p className="mt-2 text-xs text-muted">Previous month spent {money(row.previous)}{row.rollover && " · Carried forward " + money(row.carried)}</p>
        </Card>;
      })}
    {editing && <BudgetForm month={month} rows={query.data ?? []} row={editing === "new" ? undefined : editing} close={() => edit(undefined)} />}
  </div>;
}

function BudgetForm({ month, rows, row, close }: { month: string; rows: Budget[]; row?: Budget; close: () => void }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const { categories } = useTransactionCategories();
  const options = [{ label: "Overall", value: "all" }, ...categories.filter(c => c.type === "expense")
    .map(c => ({ label: c.name, value: c.id }))].filter(o => !rows.some(r => r.scope === o.value));
  const [scope, setScope] = useState(row?.scope ?? options[0]?.value ?? "");
  const [amount, setAmount] = useState(row?.amount.toString() ?? "");
  const [rollover, setRollover] = useState(row?.rollover ?? false);
  const save = useMutation({
    mutationFn: (value: number) => apiRequest("/budgets", { auth: true, method: "PUT",
      body: { month, categoryId: scope === "all" ? null : scope, amount: value, rollover } }),
    onSuccess: () => {
      close();
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: ["budgets", user!.id] }));
    },
  });
  return <Modal title={(row ? row.name : "New budget") + " · " + month} onClose={() => { if (!save.isPending) close(); }}>
    {!row && !options.length ? <p>Every category has a budget. Edit an existing limit or add an expense category in Settings.</p> :
      <form className="grid gap-4" onSubmit={e => { e.preventDefault(); if (!save.isPending) save.mutate(Number(amount)); }}>
        {!row && <DropdownSelect label="Budget for" required placeholder="Choose category" options={options} value={scope} onChange={setScope} />}
        <TextField label="Monthly limit (₹)" required type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rollover} onChange={e => setRollover(e.target.checked)} />
          Carry forward unused money from the previous month’s base limit</label>
        <p className="text-xs text-muted">Changes apply from {month} until the next saved change.</p>
        {save.isError && <p role="alert" className="text-danger">{save.error.message}</p>}
        <div className="modal-actions">
          {row && <Button variant="secondary" disabled={save.isPending} onClick={() => save.mutate(0)}>Stop budget</Button>}
          <Button type="submit" disabled={!scope || save.isPending}>Save budget</Button>
        </div>
      </form>}
  </Modal>;
}
