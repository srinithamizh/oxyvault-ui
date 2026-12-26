import { loadCurrentUser } from "@/services/authService/authService";
import { financialViews, queryKeys } from "./queryClient";
import type { QueryClient } from "@tanstack/react-query";
import { apiRequest, openAccountSocket } from "@/services/apiClient/apiClient";

export function refreshFinances(client: QueryClient, userId: string) {
  const filter = financialViews(userId);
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
  let lastCheck = Date.now();
  let checkSocket: (() => void) | undefined;

  async function connect() {
    request = new AbortController();
    const { signal } = request;
    // Serialize a resume check with incoming socket messages. A late HTTP
    // response must never move either revision counter backwards.
    let queue = Promise.resolve();
    function apply(next: string) {
      const result = queue.then(() => refresh(next));
      queue = result.catch(() => {});
      return result;
    }
    async function refresh(next: string) {
      lastCheck = Date.now();
      if (signal.aborted || next === revision) return;
      const [finance, account] = next.split(".");
      const [previousFinance, previousAccount] = revision.split(".");
      if (BigInt(finance) < BigInt(previousFinance) || BigInt(account ?? 0) < BigInt(previousAccount ?? 0)) return;
      const audit = { queryKey: ["auditLogs", userId] };
      void client.cancelQueries(audit);
      await Promise.all([
        client.invalidateQueries(audit, { throwOnError: true }),
        account !== previousAccount && refreshAccount(client, userId, signal),
        finance !== previousFinance && refreshFinances(client, userId),
      ]);
      if (!signal.aborted) revision = next;
    }

    let checking = false;
    checkSocket = () => {
      if (checking || signal.aborted) return;
      checking = true;
      // Omitting "since" returns the current revision immediately, even
      // when the browser still considers a suspended socket connected.
      void apiRequest<{ revision: string }>("/changes", { signal })
        .then(({ revision }) => apply(revision))
        .catch(() => {
          // Keep the socket and its normal reconnect path on transient errors.
        })
        .finally(() => { checking = false; });
    };
    try {
      await openAccountSocket(signal, apply);
    } catch {
      // A proxy may block WebSocket upgrades. Try the compatible endpoint before reconnecting.
    }
    if (signal.aborted) return;
    checkSocket = undefined;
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
    if (document.hidden) return;
    if (checkSocket) return checkSocket();
    request?.abort();
    window.clearTimeout(timer);
    void connect();
  }

  // Strict Mode immediately cleans up its first effect. Only open a socket for the surviving mount.
  timer = window.setTimeout(connect, 0);
  // One small revision read for the whole visible app if the socket goes
  // quiet. Long polling already checks the revision and needs no extra reads.
  const safetyCheck = window.setInterval(() => {
    if (!document.hidden && Date.now() - lastCheck >= 30_000) checkSocket?.();
  }, 30_000);
  window.addEventListener("focus", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("online", resume);
  document.addEventListener("visibilitychange", resume);
  return () => {
    window.clearInterval(safetyCheck);
    window.removeEventListener("focus", resume);
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("online", resume);
    document.removeEventListener("visibilitychange", resume);
    request?.abort();
    window.clearTimeout(timer);
  };
}
