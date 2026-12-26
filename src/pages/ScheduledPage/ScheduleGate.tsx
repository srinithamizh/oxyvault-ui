import { expireInactiveFinances } from "@/data/queryClient";
import TextField from "@/components/TextField/TextField";
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiAlertCircle } from "react-icons/fi";
import { useAuth } from "@/hooks/useAuth/useAuth";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import { apiRequest } from "@/services/apiClient/apiClient";
import { formatCurrency } from "@/utils/formatCurrency/formatCurrency";
import { actions, failureText, notifications, stamp, type Schedule } from "./schedules";
import { usePayment } from "./PaymentFields";
import SourcesProvider from "@/features/settings/sources/SourcesProvider/SourcesProvider";
import PaymentMethodsProvider from "@/features/settings/paymentMethods/PaymentMethodsProvider/PaymentMethodsProvider";

function Resolution({ item, count, refresh }: { item: Schedule; count: number; refresh: () => Promise<unknown> }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const { plan } = item;
  const variable = item.automatic && plan.action === "CONTRIBUTION" && plan.amount == null;
  const [amount, setAmount] = useState("");
  const valid = !variable || (/^\d{1,14}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0);
  const payment = usePayment(!!plan.loanId, plan.sourceId, plan.paymentId);
  const change = useMutation({
    mutationFn: (decision: "SKIP" | "RETRY") => apiRequest("/schedules/" + item.id + "/resolve", {
      method: "POST", body: { decision, runId: item.runId, ...payment.fields,
        ...(variable && decision === "RETRY" ? { amount } : {}) },
    }),
    onSuccess: () => { if (user) expireInactiveFinances(client, user.id); },
    onSettled: async () => { await refresh(); },
  });
  return <>
    <div className="flex items-center gap-2 text-sm font-semibold text-danger">
      <FiAlertCircle /> Action required · {count} pending
    </div>
    <h1 className="text-xl">{variable ? "Savings Scheme contribution due" : "Scheduled transaction failed"}</h1>
    <div className="space-y-1 rounded-xl bg-accent-soft p-4">
      <h3>{plan.name}</h3>
      <p>{actions[plan.action]} {plan.amount && formatCurrency(plan.amount + (plan.interest ?? 0))}</p>
      <p className="text-sm">{stamp(item.nextRun, plan.timeZone)}</p>
      <p role="alert" className="text-danger">{item.failure}</p>
    </div>
    <p className="text-sm text-muted">{variable ? "Confirm the amount and payment details or skip this occurrence." : "Retry with the correct payment details or skip this occurrence to continue."} Future dates and payment settings stay the same.</p>
    {variable && <TextField label="Contribution amount (₹)" type="number" min="0.01" step="0.01"
      required value={amount} onChange={e => setAmount(e.target.value)} />}
    {payment.controls}
    {change.isError && <p role="alert" className="text-danger">{failureText(change.error)}</p>}
    <div className="flex flex-wrap justify-end gap-3">
      <Button variant="secondary" disabled={change.isPending} onClick={() => change.mutate("SKIP")}>Skip this occurrence</Button>
      <Button disabled={!valid || !payment.valid || change.isPending} onClick={() => change.mutate("RETRY")}>{variable ? "Record contribution" : "Retry payment"}</Button>
    </div>
  </>;
}

export default function ScheduleGate({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const alerts = useQuery({
    queryKey: ["schedule-notifications", user?.id], queryFn: async () => {
      const result = await notifications();
      setBlocked(false);
      return result;
    },
    refetchOnWindowFocus: true, meta: { requiresAuth: true, showGlobalLoader: false },
  });
  const { refetch } = alerts;
  useEffect(() => {
    const refresh = () => {
      setBlocked(true);
      void refetch({ cancelRefetch: false });
    };
    window.addEventListener("schedule-blocked", refresh);
    return () => window.removeEventListener("schedule-blocked", refresh);
  }, [refetch]);
  const failed = alerts.data?.failures[0];
  if (!failed && !blocked) return children;
  return <main className="grid min-h-screen place-items-center p-4">
    <Card className="flex w-full max-w-lg flex-col gap-4">
      {failed ? <SourcesProvider autoCreateCash={false}><PaymentMethodsProvider>
        <Resolution key={failed.runId} item={failed} count={alerts.data!.failures.length} refresh={refetch} />
      </PaymentMethodsProvider></SourcesProvider> : alerts.isError ? <>
        <p role="alert">Unable to check scheduled transactions.</p>
        <Button onClick={() => void refetch()}>Try again</Button>
      </> : <p role="status">Checking scheduled transactions…</p>}
      {logoutFailed && <p role="alert">Could not sign out. Please try again.</p>}
      <Button variant="ghost" onClick={() => logout().catch(() => setLogoutFailed(true))}>Sign out</Button>
    </Card>
  </main>;
}
