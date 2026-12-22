import { loadCurrentUser } from "@/services/authService/authService";
import { queryKeys } from "./queryClient";
import type { QueryClient } from "@tanstack/react-query";
import { apiRequest, openAccountSocket } from "@/services/apiClient/apiClient";

const financialKeys = new Set([
  "dashboard", "sources", "paymentMethods", "transactionCategories", "transactions",
  "savings-goals", "availability", "transfers", "budgets", "favorites", "plans", "loans", "investments", "schedules", "schedule-notifications",
]);

export function refreshFinances(client: QueryClient, userId: string) {
  const filter = {
    predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
      queryKey[1] === userId && financialKeys.has(String(queryKey[0])),
  };
  // An initial request started before the commit could otherwise overwrite the new balance.
  void client.cancelQueries(filter);
  return client.invalidateQueries(filter, { throwOnError: true });
}

async function refreshAccount(client: QueryClient, userId: string, signal: AbortSignal) {
  const profile = await loadCurrentUser();
  if (signal.aborted || profile.id !== userId) return;
  client.setQueryData(queryKeys.currentUser, profile);
  const directory = { queryKey: ["adminUsers"] };
  if (profile.role !== "admin") client.removeQueries(directory);
  const settings = { queryKey: ["appearance", userId] };
  void client.cancelQueries(settings);
  if (profile.role === "admin") void client.cancelQueries(directory);
  await Promise.all([
    client.invalidateQueries(settings, { throwOnError: true }),
    profile.role === "admin" && client.invalidateQueries(directory, { throwOnError: true }),
  ]);
}

export function watchAccount(client: QueryClient, userId: string) {
  let revision = "0";
  let retry = 1000;
  let timer: number;
  let request: AbortController | undefined;
  let socketActive = false;

  async function connect() {
    request = new AbortController();
    const { signal } = request;
    async function apply(next: string) {
      if (signal.aborted || next === revision) return;
      const [finance, account] = next.split(".");
      const [previousFinance, previousAccount] = revision.split(".");
      const audit = { queryKey: ["auditLogs", userId] };
      void client.cancelQueries(audit);
      await Promise.all([
        client.invalidateQueries(audit),
        account !== previousAccount && refreshAccount(client, userId, signal),
        finance !== previousFinance && refreshFinances(client, userId),
      ]);
      if (!signal.aborted) revision = next;
    }

    socketActive = true;
    try {
      await openAccountSocket(signal, apply);
    } catch {
      // A proxy may block WebSocket upgrades. Try the compatible endpoint before reconnecting.
    }
    if (signal.aborted) return;
    socketActive = false;
    try {
      const result = await apiRequest<{ revision: string }>("/changes", {
        query: { since: revision }, signal,
      });
      await apply(result.revision);
      retry = 1000;
    } catch {
      if (signal.aborted) return;
      timer = window.setTimeout(connect, retry);
      retry = Math.min(retry * 2, 10000);
      return;
    }
    if (!signal.aborted) timer = window.setTimeout(connect, 50);
  }

  function resume() {
    if (document.hidden || socketActive) return;
    request?.abort();
    window.clearTimeout(timer);
    void connect();
  }

  // Strict Mode immediately cleans up its first effect. Only open a socket for the surviving mount.
  timer = window.setTimeout(connect, 0);
  window.addEventListener("online", resume);
  document.addEventListener("visibilitychange", resume);
  return () => {
    window.removeEventListener("online", resume);
    document.removeEventListener("visibilitychange", resume);
    request?.abort();
    window.clearTimeout(timer);
  };
}
