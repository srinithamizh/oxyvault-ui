import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiArrowDownLeft, FiArrowUpRight, FiEdit2, FiPlus, FiStar, FiTrash2 } from "react-icons/fi";
import Button from "@/components/Button/Button";
import IconButton from "@/components/IconButton/IconButton";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { useSources } from "@/hooks/useSources/useSources";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import { apiRequest } from "@/services/apiClient/apiClient";
import type { Draft } from "./parse";

export interface Favorite {
  id: string;
  version: number;
  kind: "INCOME" | "EXPENSE";
  description: string;
  amount?: number | null;
  sourceId: string;
  categoryId: string;
  paymentId?: string | null;
}

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function Favorites({ onSelect }: {
  onSelect: (draft: Draft, edit?: Favorite | "new") => void;
}) {
  const { user } = useAuth();
  const { sources } = useSources();
  const { categories } = useTransactionCategories();
  const client = useQueryClient();
  const [removing, setRemoving] = useState<Favorite>();
  const queryKey = ["favorites", user!.id];
  const list = useQuery({
    queryKey, queryFn: ({ signal }) => apiRequest<Favorite[]>("/favorites", { signal }),
    meta: { requiresAuth: true },
  });
  const remove = useMutation({
    mutationFn: (f: Favorite) => apiRequest<void>("/favorites/" + f.id, {
      method: "DELETE", query: { version: String(f.version) },
    }),
    onSuccess: () => setRemoving(undefined),
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
  if (removing) return <>
    <p>Remove <strong>{removing.description}</strong> from Favorites? Past transactions will stay in Reports.</p>
    {remove.error && <p role="alert" className="text-danger">Couldn’t remove this favorite. Go back and try again.</p>}
    <div className="modal-actions">
      <Button variant="secondary" disabled={remove.isPending} onClick={() => setRemoving(undefined)}>Cancel</Button>
      <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(removing)}>Remove favorite</Button>
    </div>
  </>;

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-muted">Select a favorite to review it.</p>
      <Button icon={FiPlus} onClick={() => onSelect({
        description: "", amount: "", type: "expense", sourceId: "", paymentId: "", categoryId: "",
      }, "new")}>New favorite</Button>
    </div>
    {list.isPending ? <p role="status">Loading favorites…</p>
      : list.isError ? <Button variant="secondary" onClick={() => void list.refetch()}>Couldn’t load favorites. Retry</Button>
      : !list.data.length ? <div className="rounded-xl bg-surface-2 p-5 text-center text-muted">
        <FiStar className="mx-auto mb-2 text-accent-dark" size={22} />
        Save frequent expenses and income here. You can leave the amount blank for purchases that vary.
      </div> : <ul className="divide-y divide-border">
        {list.data.map(f => {
          const income = f.kind === "INCOME";
          const Icon = income ? FiArrowDownLeft : FiArrowUpRight;
          const source = sources.find(s => s.id === f.sourceId);
          const category = categories.find(c => c.id === f.categoryId);
          const draft: Draft = { description: f.description, amount: f.amount?.toFixed(2) ?? "",
            type: income ? "income" : "expense", categoryId: f.categoryId, sourceId: f.sourceId, paymentId: f.paymentId ?? "" };
          return <li key={f.id} className="flex items-center gap-1 py-2">
            <button type="button" className="min-w-0 flex-1 rounded-lg p-2 text-left hover:bg-surface-2"
              onClick={() => onSelect(draft)}>
              <strong>{f.description}</strong>
              <span className="block text-xs text-muted">{category?.name ?? "Choose category"} · {source?.name ?? "Choose source"}</span>
              <span className={`mt-1 flex items-center gap-1 text-xs font-semibold ${income ? "text-success-text" : "text-danger"}`}>
                <Icon aria-hidden="true" />{income ? "Income" : "Expense"} · {f.amount == null ? "Enter amount" : money.format(f.amount)}
              </span>
            </button>
            <IconButton icon={FiEdit2} label={"Edit " + f.description} onClick={() => onSelect(draft, f)} />
            <IconButton icon={FiTrash2} label={"Remove " + f.description} onClick={() => { remove.reset(); setRemoving(f); }} />
          </li>;
        })}
      </ul>}
  </>;
}
