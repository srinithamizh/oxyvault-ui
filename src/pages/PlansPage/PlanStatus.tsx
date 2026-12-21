import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FiCheckCircle, FiRotateCcw } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import { refreshFinances } from "@/data/accountSync";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { apiRequest } from "@/services/apiClient/apiClient";
import type { Plan } from "./PlansPage";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const actions = { ACTIVE: "Reopen plan", COMPLETED: "Complete plan", CANCELLED: "Cancel plan" };

export default function PlanStatus({ plan }: { plan: Plan }) {
  const active = plan.status === "ACTIVE";
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Plan["status"]>(active ? "COMPLETED" : "ACTIVE");
  const client = useQueryClient();
  const { user } = useAuth();
  const change = useMutation({
    mutationFn: () => apiRequest<void>(`/plans/${plan.id}/status`, {
      method: "PUT", body: { expectedStatus: plan.status, status: target },
    }),
    onSuccess: () => {
      setOpen(false);
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: ["plans", user!.id] }));
    },
  });
  function close() {
    if (!change.isPending) {
      setOpen(false);
      change.reset();
    }
  }
  return <>
    <Button mobileIconOnly variant="secondary" icon={active ? FiCheckCircle : FiRotateCcw}
      onClick={() => { setTarget(active ? "COMPLETED" : "ACTIVE"); setOpen(true); }}>
      {active ? "Close plan" : "Reopen plan"}
    </Button>
    {open && <Modal title={active ? "Close expense plan" : "Reopen expense plan"} onClose={close}>
      <div className="space-y-4 text-sm">
        <strong>{plan.name}</strong>
        {active ? <>
          <fieldset className="grid gap-2" disabled={change.isPending}>
            <legend className="mb-2">How did the activity end?</legend>
            {(["COMPLETED", "CANCELLED"] as const).map(status =>
              <label key={status} className="flex cursor-pointer items-center gap-2 rounded-xl border border-border p-3">
                <input type="radio" name="plan-status" checked={target === status} onChange={() => setTarget(status)} />
                {status === "COMPLETED" ? "Completed" : "Cancelled"}
              </label>)}
          </fieldset>
          {(plan.toPay > 0 || plan.toReceive > 0) && <p className="rounded-xl bg-surface-2 p-3">
            Outstanding at closure: {money.format(plan.toPay)} to pay and {money.format(plan.toReceive)} to receive.
            Closing does not settle these amounts.
          </p>}
          <p>History and PDF downloads stay available. Reopen the plan to edit it or record payments and refunds.</p>
        </> : <p>Resume editing this plan and tracking any outstanding payments and refunds.</p>}
        <p className="text-muted">Transactions and account balances will stay unchanged.</p>
        {change.error && <p role="alert" className="text-danger">{change.error.message}</p>}
        <div className="modal-actions">
          <Button variant="secondary" disabled={change.isPending} onClick={close}>Back</Button>
          <Button variant={target === "CANCELLED" ? "danger" : "primary"} disabled={change.isPending}
            onClick={() => change.mutate()}>{actions[target]}</Button>
        </div>
      </div>
    </Modal>}
  </>;
}
