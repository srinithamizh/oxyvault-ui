import { requestId as createRequestId } from "@/utils/requestId";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiArrowRight, FiPlus } from "react-icons/fi";
import { Link } from "react-router";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import Modal from "@/components/Modal/Modal";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import TextField from "@/components/TextField/TextField";
import PageHeader from "@/components/PageHeader/PageHeader";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { useSources } from "@/hooks/useSources/useSources";
import { refreshFinances } from "@/data/accountSync";
import { apiRequest } from "@/services/apiClient/apiClient";
import { formatCurrency as money } from "@/utils/formatCurrency/formatCurrency";

interface Transfer { id: string; origin: string; destination: string; amount: number; createdAt: string }

export default function Transfers() {
  const { user } = useAuth();
  const [open, show] = useState(false);
  const history = useQuery({
    queryKey: ["transfers", user?.id], meta: { requiresAuth: true },
    queryFn: ({ signal }) => apiRequest<Transfer[]>("/transfers", { signal, auth: true }),
  });
  return <div className="grid gap-5 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <PageHeader title="Transfers" subtitle="Move money between your accounts without changing income or expenses." />
      <div className="ml-auto"><Button mobileIconOnly icon={FiPlus} onClick={() => show(true)}>New transfer</Button></div>
    </div>
    <Card>
      <h2>Recent transfers</h2>
      {history.isError ? <button onClick={() => void history.refetch()}>Unable to load. Retry</button>
        : history.isPending ? <p>Loading…</p> : !history.data.length ? <p className="mt-3 text-muted">No transfers yet</p>
        : <ul className="divide-y divide-border">{history.data.map(row =>
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div><strong>{row.origin} <FiArrowRight className="inline text-accent" aria-label="to" /> {row.destination}</strong>
              <p className="text-xs text-muted">{new Date(row.createdAt).toLocaleString("en-IN")}</p></div>
            <strong>{money(row.amount)}</strong>
          </li>)}</ul>}
    </Card>
    {open && <TransferForm close={() => show(false)} />}
  </div>;
}

export function TransferForm({ close, message = "" }: { close: () => void; message?: string }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const { sources } = useSources();
  const accounts = sources.filter(s => s.type !== "loan");
  const parsed = message.trim().match(/^transfer\s+₹?([\d,]+(?:\.\d{1,2})?)\s+from\s+(.+?)\s+to\s+(.+)$/i);
  const match = (name?: string) => {
    const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+bank$/, "");
    const matches = accounts.filter(s => normalize(s.name) === normalize(name ?? ""));
    return matches.length === 1 ? matches[0].id : "";
  };
  const [originId, origin] = useState(() => match(parsed?.[2]));
  const [destinationId, destination] = useState(() => match(parsed?.[3]));
  const [value, change] = useState(parsed?.[1].replaceAll(",", "") ?? "");
  const [requestId] = useState(createRequestId);
  const from = accounts.find(s => s.id === originId && s.type !== "card");
  const to = accounts.find(s => s.id === destinationId && s.id !== originId);
  const amount = Number(value);
  const card = to?.type === "card";
  const valid = from && to && amount > 0 && amount <= from.balance && (!card || amount <= to.balance);
  const save = useMutation({
    mutationFn: () => apiRequest("/transfers", { auth: true, method: "POST", body: { requestId, originId, destinationId, amount } }),
    onSuccess: () => {
      close();
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: ["transfers", user!.id] }));
    },
  });
  const option = (s: typeof accounts[number]) => ({ value: s.id, label: s.name });
  return <Modal title="New transfer" onClose={() => { if (!save.isPending) close(); }}>
    <form className="grid gap-4" onSubmit={e => { e.preventDefault(); if (valid && !save.isPending) save.mutate(); }}>
      <DropdownSelect label="From" required placeholder="Choose bank or cash" value={from?.id ?? ""}
        options={accounts.filter(s => s.type !== "card").map(option)} onChange={id => { origin(id); if (id === destinationId) destination(""); }} />
      <DropdownSelect label="To" required placeholder="Choose destination" value={to?.id ?? ""}
        options={accounts.filter(s => s.id !== originId).map(option)} onChange={destination} />
      <TextField label="Amount (₹)" type="number" min="0.01" step="0.01" required value={value} onChange={e => change(e.target.value)} />
      {accounts.length < 2 && <Link className="text-accent-dark" to="/settings/sources" onClick={close}>Add another account in Settings</Link>}
      <div className="rounded-xl bg-accent-soft p-3 text-sm [overflow-wrap:anywhere]">
        {from && <p>{from.name} · {money(from.balance)} → {money(from.balance - amount)}</p>}
        {to && <p>{to.name}{card && " outstanding"} · {money(to.balance)} → {money(to.balance + (card ? -amount : amount))}</p>}
        <p>Records a transfer in OxyVault only.</p>
      </div>
      {from && to && amount > 0 && !valid && <p role="alert" className="text-danger">Amount exceeds the available balance or outstanding debt.</p>}
      {save.isError && <p role="alert" className="text-danger">{save.error.message}</p>}
      <div className="modal-actions"><Button variant="secondary" onClick={close} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={!valid || save.isPending}>Confirm transfer</Button></div>
    </form>
  </Modal>;
}
