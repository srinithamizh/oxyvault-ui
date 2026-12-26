import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiTrash2 } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Modal from "@/components/Modal/Modal";
import { refreshFinances } from "@/data/accountSync";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { apiRequest } from "@/services/apiClient/apiClient";
import { failureText, overview, stamp } from "../ScheduledPage/schedules";
import { investmentTypes, type Loan } from "./loans";

export default function DeleteLoan({ loan }: { loan: Loan }) {
  const [open, setOpen] = useState(false);
  const type = loan.kind && loan.kind !== "DEBIT" ? investmentTypes[loan.kind]
    : loan.direction === "CREDIT" ? "credit" : "debit";
  return <div className="mt-4 flex justify-end border-t border-border pt-3">
    <Button variant="secondary" className="text-danger!" icon={FiTrash2} onClick={() => setOpen(true)}>
      Delete {type}
    </Button>
    {open && <Confirmation loan={loan} type={type} close={() => setOpen(false)} />}
  </div>;
}

function Confirmation({ loan, type, close }: { loan: Loan; type: string; close: () => void }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const investment = !!loan.kind && loan.kind !== "DEBIT";
  const linked = useQuery({
    queryKey: ["schedules", user?.id, "delete", loan.id],
    // Always check dependencies again when opening the deletion dialog.
    staleTime: 0, gcTime: 0,
    queryFn: async () => (await overview()).active.filter(s => s.plan.loanId === loan.id),
    meta: { requiresAuth: true },
  });
  const remove = useMutation({
    mutationFn: (confirmedRuns: string[]) => apiRequest<void>(
      (investment ? "/investments/" : "/loans/") + loan.id,
      { method: "DELETE", body: { confirmed: true, confirmedRuns } },
    ),
    onSuccess: () => {
      close();
      if (params.has("loan")) {
        const path = investment ? "/investments" : "/credits-debits/" + loan.direction.toLowerCase() + "s";
        void navigate(path, { replace: true });
      }
      void refreshFinances(client, user!.id).catch(() => client.invalidateQueries({ queryKey: [investment ? "investments" : "loans", user!.id] }));
    },
  });
  const schedules = linked.data ?? [];
  const ready = linked.isSuccess && !linked.isFetching && !remove.isPending;
  return <Modal title={`Delete ${type}?`} onClose={() => { if (!remove.isPending) close(); }}>
    <div className="space-y-4 text-sm">
      <p>This will remove <strong>{loan.name}</strong> from {investment ? "Investments" : "Credits / Debits"}.</p>
      {linked.isError ? <Button variant="secondary" onClick={() => void linked.refetch()}>Couldn’t check schedules. Retry</Button>
        : linked.isFetching ? <p role="status">Checking linked schedules…</p>
        : schedules.length ? <div className="rounded-xl bg-danger-soft p-3">
          <strong className="text-danger">These linked schedules will stop:</strong>
          <ul className="mt-2 space-y-2">
            {schedules.map(s => <li key={s.id}>
              <div>{s.plan.name}</div>
              <div className="text-xs">{s.failure ? "Pending" : "Next run"} · {stamp(s.nextRun, s.plan.timeZone)}</div>
            </li>)}
          </ul>
        </div> : <p>No active schedules are linked.</p>}
      <p>Past transactions, schedule history and account balances will stay unchanged. This action cannot be undone.</p>
      {remove.error && <p role="alert" className="text-danger">{failureText(remove.error)}</p>}
      <div className="modal-actions">
        <Button variant="secondary" disabled={remove.isPending} onClick={close}>Cancel</Button>
        <Button variant="danger" disabled={!ready} onClick={() => remove.mutate(schedules.map(s => s.runId))}>
          {schedules.length ? "Delete and stop schedules" : "Confirm deletion"}
        </Button>
      </div>
    </div>
  </Modal>;
}
