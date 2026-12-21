import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import Button from "@/components/Button/Button";
import IconButton from "@/components/IconButton/IconButton";
import Modal from "@/components/Modal/Modal";
import TextField from "@/components/TextField/TextField";
import { refreshFinances } from "@/data/accountSync";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { apiRequest } from "@/services/apiClient/apiClient";

import type { Plan } from "./PlansPage";

interface Props {
  plan: Plan;
  detail?: boolean;
}

export default function PlanActions({ plan, detail }: Props) {
  const [action, setAction] = useState<"edit" | "delete">();
  const [name, setName] = useState("");
  const { user } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const deleting = action === "delete";
  const invalid = !deleting && (!name.trim() || name.trim() === plan.name);
  const save = useMutation({
    mutationFn: () => apiRequest<void>(`/plans/${plan.id}`, deleting
      ? { method: "DELETE" }
      : { method: "PUT", body: { name: name.trim() } }),
    onSuccess: () => {
      setAction(undefined);
      if (deleting && detail) void navigate("/plans", { replace: true });
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: ["plans", user!.id] }));
    },
  });
  function close() {
    if (!save.isPending) {
      setAction(undefined);
      save.reset();
    }
  }
  return <>
    {plan.status === "ACTIVE" && <IconButton icon={FiEdit2} label={`Edit plan ${plan.name}`} title="Edit plan"
      onClick={() => { setName(plan.name); setAction("edit"); }} />}
    <IconButton icon={FiTrash2} label={`Delete plan ${plan.name}`} title="Delete plan"
      className="hover:text-danger" onClick={() => setAction("delete")} />
    {action && <Modal title={deleting ? "Delete expense plan?" : "Edit expense plan"} onClose={close}>
      <form className="flex flex-col gap-4 text-sm" onSubmit={event => {
        event.preventDefault();
        if (!save.isPending && !invalid) save.mutate();
      }}>
        {deleting ? <>
          <p>Deleting <strong>{plan.name}</strong> permanently removes its items, unpaid amounts and pending refund reminders.</p>
          <p>Recorded payments, income and refunds stay in Reports. Account balances stay the same.</p>
        </> : <TextField label="Plan name" required maxLength={100} value={name}
          disabled={save.isPending} onChange={event => setName(event.target.value)} />}
        {save.error && <p role="alert" className="text-danger">{save.error.message}</p>}
        <div className="modal-actions">
          <Button variant="secondary" disabled={save.isPending} onClick={close}>Cancel</Button>
          <Button type="submit" variant={deleting ? "danger" : "primary"} disabled={invalid || save.isPending}>
            {deleting ? "Delete plan" : "Save changes"}
          </Button>
        </div>
      </form>
    </Modal>}
  </>;
}
