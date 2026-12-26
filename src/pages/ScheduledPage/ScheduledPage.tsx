import { expireInactiveFinances } from "@/data/queryClient";
import { investmentTypes } from "../LendingPage/loans";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FiCalendar, FiEdit2, FiPlus, FiStopCircle, FiClock } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import PageHeader from "@/components/PageHeader/PageHeader";
import SegmentedControl from "@/components/SegmentedControl/SegmentedControl";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { useSources } from "@/hooks/useSources/useSources";
import { formatCurrency } from "@/utils/formatCurrency/formatCurrency";
import { apiRequest } from "@/services/apiClient/apiClient";
import ScheduleForm from "./ScheduleForm";
import { actions, days, failureText, overview, stamp, type Schedule } from "./schedules";

function automaticType(plan: Schedule["plan"], kind: Schedule["investmentKind"]) {
  if (kind) return investmentTypes[kind];
  if (plan.action === "REPAYMENT") return "EMI";
  if (plan.action === "CONTRIBUTION") return plan.amount == null ? "Savings Scheme" : "RD";
  return null;
}

function recurrence({ frequency, everyN, weekdays }: Schedule["plan"]) {
  if (frequency === "ONCE") return "Once";
  const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[frequency];
  const repeat = everyN === 1 ? "Every " + unit : "Every " + everyN + " " + unit + "s";
  return frequency === "WEEKLY" ? repeat + " · " + days.filter((_, i) => weekdays & (1 << i)).join(", ") : repeat;
}

export default function ScheduledPage() {
  const { user } = useAuth();
  const { sources } = useSources();
  const [params, setParams] = useSearchParams();
  const history = params.get("view") === "history";
  const [dialog, setDialog] = useState<Schedule | "new" | null>(null);
  const client = useQueryClient();
  const queryKey = ["schedules", user?.id];
  const list = useQuery({ queryKey, queryFn: overview, meta: { requiresAuth: true } });
  const stop = useMutation({
    mutationFn: (id: string) => apiRequest("/schedules/" + id, { method: "DELETE" }),
    onSuccess: () => {
      if (user) expireInactiveFinances(client, user.id);
      return client.invalidateQueries({ queryKey });
    },
  });
  return <div className="flex flex-col gap-5">
    <PageHeader title="Scheduled" subtitle="Manage automatic income, expenses and payments."
      action={<Button mobileIconOnly icon={FiPlus} onClick={() => setDialog("new")}>Add schedule</Button>} />
    <Card>
      <div className="mb-5 max-w-sm">
        <SegmentedControl label="Scheduled transactions" name="view" value={history ? "history" : "upcoming"}
          onChange={view => setParams(view === "history" ? { view } : {})}
          options={[{ value: "upcoming", label: "Upcoming" }, { value: "history", label: "History" }]} />
      </div>
      {list.isPending && <p role="status">Loading schedules…</p>}
      {list.isError && <Button variant="secondary" onClick={() => void list.refetch()}>Retry loading schedules</Button>}
      {stop.isError && <p role="alert" className="text-danger">{failureText(stop.error)}</p>}
      {history ? <>
        <p className="mb-2 text-sm text-muted">Latest 50 schedule events</p>
        {list.data?.history.length === 0 && <p>No activity yet.</p>}
        {list.data?.history.map(event => <article key={event.id} className="flex flex-wrap items-center gap-4 border-t border-border py-4">
          <FiClock className="text-muted" />
          <div className="flex-1"><h3>{event.name}</h3>
            <p className="text-sm text-muted">Due {stamp(event.due)} · Recorded {stamp(event.recorded)}</p>
            {event.outcome === "FAILED" && <p className="text-sm text-danger">{event.reason}</p>}
          </div>
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold capitalize text-accent-dark">
            {event.outcome === "POSTED" ? "Done" : event.outcome.toLowerCase().replaceAll("_", " ")}
          </span>
        </article>)}
      </> : <>
        {list.data?.active.length === 0 && <div className="grid justify-items-center gap-3 py-12">
          <FiCalendar size={32} className="text-accent" /><h2>No upcoming transactions</h2>
          <p className="text-sm text-muted">Add a schedule to log a payment once or at regular intervals.</p>
        </div>}
        {list.data?.active.map(item => {
          const { id, plan, nextRun, automatic, investmentKind } = item;
          return <article key={id}
            className="flex flex-wrap items-center gap-4 border-t border-border py-4">
            <span className={"rounded-xl p-3 " + (plan.action === "INCOME" || plan.action === "PAYOUT" ? "bg-success-soft text-success-text" : plan.action === "EXPENSE" || plan.action === "CONTRIBUTION" ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent-dark")}><FiCalendar size={21} /></span>
            <div className="min-w-40 flex-1 break-words">
              <h3>{plan.name} {automatic && <span className="rounded-full bg-accent-soft px-2 py-1 text-xs text-accent-dark">{automaticType(plan, investmentKind)}</span>}</h3>
              <p className="text-sm text-muted">{actions[plan.action]} · {sources.find(s => s.id === plan.sourceId)?.name ?? "Account unavailable"}</p>
            </div>
            <div className="min-w-52 flex-1">
              <p>{stamp(nextRun, plan.timeZone)}</p>
              <p className="text-sm text-muted">{recurrence(plan)}{plan.endDate && " · Until " + plan.endDate}</p>
            </div>
            {automatic && !plan.amount && <span className="text-sm text-muted">Enter amount when due</span>}
            {plan.amount && <strong>{formatCurrency(plan.amount + (plan.interest ?? 0))}</strong>}
            <div className="flex gap-2 max-[800px]:ml-auto">
              <Button mobileIconOnly icon={FiEdit2} variant="secondary" disabled={stop.isPending} onClick={() => setDialog(item)}>Edit</Button>
              <Button mobileIconOnly icon={FiStopCircle} variant="secondary" disabled={stop.isPending} onClick={() => {
                if (window.confirm("Stop future postings for " + plan.name + "?")) stop.mutate(id);
              }}>Stop</Button>
            </div>
          </article>;
        })}
      </>}
    </Card>
    {dialog && <ScheduleForm schedule={dialog === "new" ? undefined : dialog} close={() => { setDialog(null); setParams({}); }} />}
  </div>;
}
