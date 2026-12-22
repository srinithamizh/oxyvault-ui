import { TransferForm } from "@/pages/Money/Transfers";
import Favorites, { type Favorite } from "./Favorites";
import { useRef, useState, type RefObject } from "react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FiCheckCircle, FiMessageSquare, FiSend, FiStar } from "react-icons/fi";
import Button from "@/components/Button/Button";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import Modal from "@/components/Modal/Modal";
import SegmentedControl from "@/components/SegmentedControl/SegmentedControl";
import TextField from "@/components/TextField/TextField";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { useSources } from "@/hooks/useSources/useSources";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import { refreshFinances } from "@/data/accountSync";
import { createTransaction } from "@/services/transactionsService/transactionsService";
import { ApiError, apiRequest } from "@/services/apiClient/apiClient";
import { parseMessage, type Draft } from "./parse";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const options = (rows: { name: string; id: string }[]) => rows.map(row => ({ value: row.id, label: row.name }));
const examples = ["Lunch ₹250 cash", "Petrol 1000 HDFC UPI", "Received salary 50,000"];
const grid = "grid grid-cols-2 gap-3 max-[380px]:grid-cols-1";

export default function QuickAdd({ open, setOpen }: { open: boolean; setOpen: (value: boolean) => void }) {
  const aliases = useRef(new Map<string, string>());
  return <>
    <button type="button" aria-label="Quick Add" title="Quick Add" aria-haspopup="dialog" aria-expanded={open}
      className="fixed bottom-6 right-6 z-20 flex items-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-semibold text-white shadow-lg hover:brightness-105 max-[800px]:bottom-[calc(80px+env(safe-area-inset-bottom))] max-[800px]:right-4 max-[800px]:p-3"
      onClick={() => setOpen(true)}>
      <FiMessageSquare size={21} aria-hidden="true" /><span className="max-[800px]:hidden">Quick Add</span>
    </button>
    {open && <Chat close={() => setOpen(false)} aliases={aliases} />}
  </>;
}

function Chat({ close, aliases }: { close: () => void; aliases: RefObject<Map<string, string>> }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const accounts = useSources();
  const payments = usePaymentMethods();
  const groups = useTransactionCategories();
  const loading = accounts.loading || payments.loading || groups.loading;
  const failed = [accounts.error, payments.error, groups.error].includes("load");
  const [tab, setTab] = useState<"chat" | "favorites">("chat");
  const [editing, setEditing] = useState<Favorite | "new">();
  const [transfer, setTransfer] = useState(false);
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [shortcut, setShortcut] = useState("");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const source = accounts.sources.find(s => s.id === draft?.sourceId);
  const cash = source?.type === "cash";
  const categories = groups.categories.filter(c => c.type === draft?.type);
  const amount = Number(draft?.amount);
  const validAmount = !!draft && /^\d{1,13}(?:\.\d{1,2})?$/.test(draft.amount) && amount > 0;
  const income = draft?.type === "income";
  const insufficient = !income && !!source && validAmount && amount > source.balance;
  const selectionsValid = !loading && !failed && !!draft?.description.trim() && !!source &&
    (cash || payments.methods.some(m => m.id === draft.paymentId)) &&
    categories.some(c => c.id === draft.categoryId);
  const ready = selectionsValid && validAmount && !insufficient;
  const favoriteReady = selectionsValid && (validAmount || draft?.amount === "");

  const favorite = useMutation({
    mutationFn: async (entry: Draft) => {
      const existing = editing && editing !== "new" ? editing : undefined;
      await apiRequest(existing ? "/favorites/" + existing.id : "/favorites", {
        method: existing ? "PUT" : "POST",
        query: existing ? { version: String(existing.version) } : undefined,
        body: { description: entry.description.trim(), kind: entry.type.toUpperCase(),
          amount: entry.amount ? Number(entry.amount) : null, sourceId: entry.sourceId,
          categoryId: entry.categoryId, paymentId: cash ? undefined : entry.paymentId },
      });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["favorites", user!.id] });
      setEditing(undefined);
      setDraft(undefined);
      setShortcut("");
      setTab("favorites");
    },
  });

  const save = useMutation({
    mutationFn: createTransaction,
    retry: false,
    onSuccess: async input => {
      if (shortcut.trim()) aliases.current.set(shortcut.trim().toLowerCase(), input.categoryId);
      try {
        await refreshFinances(client, user!.id);
      } catch {
        setRefreshFailed(true);
      }
    },
  });

  function update(fields: Partial<Draft>) {
    if (!draft || save.isPending || favorite.isPending) return;
    favorite.reset();
    save.reset();
    setDraft({ ...draft, ...fields });
  }

  function reset() {
    favorite.reset();
    setEditing(undefined);
    setDraft(undefined);
    setShortcut("");
    setRefreshFailed(false);
    save.reset();
  }

  function confirm() {
    if (editing || !ready || !draft || !source || save.isPending || save.isSuccess) return;
    save.mutate({
      description: draft.description.trim(), amount, currency: "INR",
      sourceId: source.id, categoryId: draft.categoryId, paymentId: cash ? undefined : draft.paymentId,
      createdAt: new Date().toISOString(),
    });
  }

  if (transfer) return <TransferForm close={close} message={message} />;
  return <Modal placement="quick" title="Quick Add" onClose={() => { if (!save.isPending && !favorite.isPending) close(); }}>
    {save.isSuccess ? <div className="space-y-4 text-sm" role="status">
      <div className="flex items-center gap-2 text-success-text"><FiCheckCircle size={20} />
        <strong>{income ? "Income" : "Expense"} saved · {money.format(save.data.amount)}</strong>
      </div>
      <p>{save.data.description}</p>
      {refreshFailed && <p>Saved successfully. Refresh the page to see the latest balances.</p>}
      <div className="modal-actions">
        <Button variant="secondary" onClick={close}>Done</Button>
        <Button onClick={() => { setMessage(""); reset(); }}>Add another</Button>
      </div>
    </div> : <div className="space-y-4 text-sm">
      {failed && <div role="alert">Couldn’t load transaction options.
        <Button variant="ghost" onClick={() => {
          void accounts.reloadSources(); void payments.reloadMethods(); void groups.reloadCategories();
        }}>Retry</Button>
      </div>}
      {!draft && <div className="flex gap-1 rounded-xl bg-surface-2 p-1" role="tablist" aria-label="Quick Add mode">
        {(["chat", "favorites"] as const).map(value =>
          <button type="button" role="tab" aria-selected={tab === value} key={value}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 font-semibold ${tab === value ? "bg-accent-soft text-accent-dark" : "text-muted"}`}
            onClick={() => { favorite.reset(); setTab(value); }}>
            {value === "chat" ? <><FiMessageSquare />Chat</> : <><FiStar />Favorites</>}
          </button>)}
      </div>}
      {!draft && tab === "favorites" ? <>
        {favorite.isSuccess && <p role="status" className="text-success-text">Favorite saved. No transaction was posted.</p>}
        <Favorites onSelect={(entry, edit) => { favorite.reset(); setEditing(edit); setDraft(entry); }} />
      </> : !draft ? <>
        <p className="mr-5 rounded-2xl rounded-bl-sm bg-surface-2 p-3">
          Tell me about one expense or income. You’ll review it before saving.
        </p>
        <div className="flex flex-wrap gap-2">
          {examples.map(example => <button type="button" key={example} onClick={() => setMessage(example)}
            className="rounded-full border border-border px-3 py-2 text-xs text-accent-dark hover:bg-accent-soft">{example}</button>)}
        </div>
        <form className="flex items-end gap-2" onSubmit={event => {
          event.preventDefault();
          if (/^\s*transfer\b/i.test(message)) return setTransfer(true);
          if (message.trim() && !loading && !failed)
            setDraft(parseMessage(message, accounts.sources, payments.methods, groups.categories, aliases.current));
        }}>
          <div className="min-w-0 flex-1">
            <TextField label="Message" value={message} maxLength={500} autoComplete="off" spellCheck={false}
              placeholder="Spent 500 for lunch using HDFC UPI" onChange={e => setMessage(e.target.value)} />
          </div>
          <button aria-label="Preview transaction" title="Preview transaction" type="submit"
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-white disabled:opacity-50"
            disabled={!message.trim() || loading || failed}><FiSend size={18} /></button>
        </form>
        <p className="text-xs text-muted">{loading ? "Loading your accounts…" : "Parsed on this device. Only details you choose to save are sent."}</p>
      </> : <>
        {tab === "chat" && <div className="ml-auto w-fit max-w-[94%] rounded-2xl rounded-br-sm bg-accent-soft px-3 py-2 text-accent-dark">{message}</div>}
        {editing ? <>
          <h3 className="font-semibold">{editing === "new" ? "New favorite" : "Edit favorite"}</h3>
          <p className="text-xs text-muted">Leave the amount blank to enter it each time. Saving a favorite won’t change your balance.</p>
        </> : <p className="text-xs text-muted">{tab === "favorites"
          ? "Review this transaction. Changes here apply only this time."
          : "Review the details and fill in any gaps. This entry will be recorded now."}</p>}
        <SegmentedControl<Draft["type"]> name="quick-kind" label="Type" value={draft.type}
          options={[{ label: "Expense", value: "expense", tone: "expense" }, { label: "Income", value: "income", tone: "income" }]}
          onChange={type => { update({ type, categoryId: "" }); setShortcut(""); }} />
        <TextField label="Description" value={draft.description} maxLength={500} required onChange={e => update({ description: e.target.value })} />
        <div className={grid}>
          <TextField label={editing ? "Amount (₹, optional)" : "Amount (₹)"} value={draft.amount} required={!editing} inputMode="decimal" placeholder="0.00"
            error={!validAmount && (!editing || draft.amount !== "") ? "Enter one positive amount with up to two decimals." : undefined}
            onChange={e => update({ amount: e.target.value })} />
          <DropdownSelect label="Category" value={draft.categoryId} options={options(categories)} placeholder="Choose category"
            required onChange={categoryId => update({ categoryId })} />
        </div>
        <div className={grid}>
          <DropdownSelect label="Source" value={draft.sourceId} options={options(accounts.sources)} placeholder="Choose source"
            required onChange={sourceId => update({ sourceId, paymentId: accounts.sources.find(s => s.id === sourceId)?.type === "cash" ? "" : draft.paymentId })} />
          {cash ? <TextField label="Payment method" value="Cash" readOnly /> :
            <DropdownSelect label="Payment method" value={draft.paymentId} options={options(payments.methods)}
              placeholder="Choose method" required onChange={paymentId => update({ paymentId })} />}
        </div>
        {!editing && source && <div aria-live="polite" className="space-y-1 rounded-xl bg-surface-2 p-3 text-xs tabular-nums">
          <p>Current source balance: {money.format(source.balance)}</p>
          {insufficient ? <p className="text-danger">Expense exceeds the source balance.</p>
            : validAmount && <p className="font-semibold">Balance after transaction: {money.format(source.balance + (income ? amount : -amount))}</p>}
        </div>}
        {!loading && !failed && <div className="flex flex-wrap gap-2 text-xs text-accent-dark underline">
          {!categories.length && <Link to="/settings/transaction-categories" onClick={close}>Add a category in Settings</Link>}
          {!accounts.sources.length && <Link to="/settings/sources" onClick={close}>Add a source in Settings</Link>}
          {source && !cash && !payments.methods.length && <Link to="/settings/payment-methods" onClick={close}>Add a payment method in Settings</Link>}
        </div>}
        {tab === "chat" && !editing && draft.categoryId && <details className="text-xs text-muted">
          <summary className="cursor-pointer">Category shortcut (optional)</summary>
          <div className="mt-2"><TextField label="Keyword for this category until refresh or sign-out" value={shortcut}
            placeholder="e.g. canteen" maxLength={40} onChange={e => setShortcut(e.target.value)} /></div>
        </details>}
        {save.error && <p className="text-danger" role="alert">{save.error instanceof ApiError && save.error.status < 500
          ? "Couldn’t save. Check the fields and current source balance."
          : "Save status unknown. Check Reports before trying again."}</p>}
        {favorite.error && <p className="text-danger" role="alert">{favorite.error instanceof ApiError && favorite.error.status === 409
          ? "Favorite changed on another device. Go back and reopen it."
          : "Couldn’t save this favorite. Check your selections and try again."}</p>}
        {tab === "chat" && !editing && <Button variant="ghost" icon={FiStar} disabled={save.isPending}
          onClick={() => { save.reset(); setEditing("new"); }}>Save as favorite</Button>}
        <div className="modal-actions">
          <Button variant="secondary" disabled={save.isPending || favorite.isPending}
            onClick={() => { if (tab === "chat" && editing) { setEditing(undefined); favorite.reset(); } else reset(); }}>
            {tab === "chat" && !editing ? "Edit message" : "Back"}
          </Button>
          {editing ? <Button disabled={!favoriteReady || favorite.isPending} onClick={() => favorite.mutate(draft)}>
            {favorite.isPending ? "Saving…" : "Save favorite"}
          </Button> : <Button disabled={!ready || save.isPending} onClick={confirm}>{save.isPending ? "Saving…" : "Confirm & save"}</Button>}
        </div>
      </>}
    </div>}
  </Modal>;
}
