import { StrictMode, useEffect } from "react";
import { renderHook } from "@testing-library/react";
import { QueryObserver } from "@tanstack/react-query";
import { apiRequest, openAccountSocket } from "@/services/apiClient/apiClient";
import { createQueryClient } from "./queryClient";
import { watchAccount } from "./accountSync";

vi.mock("@/services/apiClient/apiClient", () => ({ apiRequest: vi.fn(), openAccountSocket: vi.fn() }));

it("applies remote changes to active balances and expires only this user's cached reports", async () => {
  const client = createQueryClient();
  const key = ["dashboard", "alice", "Asia/Kolkata"];
  const fetchBalance = vi.fn(async () => 75);
  const observer = new QueryObserver(client, {
    queryKey: key, initialData: 100, staleTime: Infinity, queryFn: fetchBalance,
  });
  const unsubscribe = observer.subscribe(() => {});
  client.setQueryData(["transactions", "alice", 0], []);
  client.setQueryData(["auditLogs", "alice", "FINANCE", 0], []);
  client.setQueryData(["sources", "bob"], []);
  // Keep non-financial observers mounted during the sync.
  const detach = client.getQueryCache().getAll().map(({ queryKey }) =>
    new QueryObserver(client, { queryKey, enabled: false }).subscribe(() => {}));
  vi.mocked(apiRequest).mockResolvedValueOnce({ revision: "2" })
    .mockImplementation(() => new Promise(() => {}));
  const stop = watchAccount(client, "alice");
  try {
    await vi.waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
    expect(client.getQueryData(key)).toBe(75);
    expect(client.getQueryState(["auditLogs", "alice", "FINANCE", 0])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["transactions", "alice", 0])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["sources", "bob"])?.isInvalidated).toBe(false);
    expect(vi.mocked(apiRequest).mock.calls[1][1]?.query).toEqual({ since: "2" });
  } finally {
    stop();
    detach.forEach(unsubscribe => unsubscribe());
    unsubscribe();
    client.clear();
  }
  expect(vi.mocked(apiRequest).mock.calls[1][1]?.signal?.aborted).toBe(true);
});

it("resumes after a disconnect without refreshing unchanged balances", async () => {
  const client = createQueryClient();
  client.setQueryData(["sources", "alice"], []);
  // Keep non-financial observers mounted during the sync.
  const detach = client.getQueryCache().getAll().map(({ queryKey }) =>
    new QueryObserver(client, { queryKey, enabled: false }).subscribe(() => {}));
  vi.mocked(apiRequest).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ revision: "0" }).mockImplementation(() => new Promise(() => {}));
  const stop = watchAccount(client, "alice");
  try {
    await vi.waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(1));
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(3));
    expect(client.getQueryState(["sources", "alice"])?.isInvalidated).toBe(false);
  } finally {
    stop();
    detach.forEach(unsubscribe => unsubscribe());
    client.clear();
  }
});

it("updates the current role and clears admin data on remote demotion", async () => {
  const client = createQueryClient();
  client.setQueryData(["adminUsers", 0, 25], ["private"]);
  client.setQueryData(["appearance", "alice"], { mode: "light" });
  client.setQueryData(["dashboard", "alice"], 80);
  client.setQueryData(["auth", "currentUser"], { role: "admin" });
  // Keep non-financial observers mounted during the sync.
  const detach = client.getQueryCache().getAll().map(({ queryKey }) =>
    new QueryObserver(client, { queryKey, enabled: false }).subscribe(() => {}));
  vi.mocked(apiRequest).mockResolvedValueOnce({ revision: "0.1" })
    .mockResolvedValueOnce({ id: "alice", role: "USER", name: "Alice" })
    .mockImplementation(() => new Promise(() => {}));
  const stop = watchAccount(client, "alice");
  try {
    await vi.waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(3));
    expect(client.getQueryData(["auth", "currentUser"])).toMatchObject({ role: "user" });
    expect(client.getQueryData(["adminUsers", 0, 25])).toBeUndefined();
    expect(client.getQueryState(["appearance", "alice"])?.isInvalidated).toBe(true);
    expect(client.getQueryState(["dashboard", "alice"])?.isInvalidated).toBe(false);
  } finally {
    stop();
    detach.forEach(unsubscribe => unsubscribe());
    client.clear();
  }
});

it("consumes multiple revisions on one socket without polling and closes on logout", async () => {
  const client = createQueryClient();
  const key = ["dashboard", "alice"];
  const fetchBalance = vi.fn(async () => 55);
  const observer = new QueryObserver(client, {
    queryKey: key, initialData: 100, staleTime: Infinity, queryFn: fetchBalance,
  });
  const unsubscribe = observer.subscribe(() => {});
  vi.mocked(openAccountSocket).mockImplementationOnce(() => new Promise(() => {}));
  const stop = watchAccount(client, "alice");
  await vi.waitFor(() => expect(openAccountSocket).toHaveBeenCalledTimes(1));
  const [signal, deliver] = vi.mocked(openAccountSocket).mock.calls[0];
  try {
    await deliver("1");
    await deliver("1");
    await deliver("2");
    expect(fetchBalance).toHaveBeenCalledTimes(2);
    expect(apiRequest).not.toHaveBeenCalled();
  } finally {
    stop();
    unsubscribe();
    client.clear();
  }
  expect(signal.aborted).toBe(true);
});

it("opens one socket in Strict Mode and keeps it during visibility and online events", async () => {
  const client = createQueryClient();
  vi.mocked(openAccountSocket).mockImplementation(() => new Promise(() => {}));
  vi.mocked(apiRequest).mockResolvedValue({ revision: "0" });
  const { unmount } = renderHook(() => {
    useEffect(() => watchAccount(client, "alice"), []);
  }, { wrapper: StrictMode });
  await vi.waitFor(() => expect(openAccountSocket).toHaveBeenCalledTimes(1));
  const [signal] = vi.mocked(openAccountSocket).mock.calls[0];
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("online"));
  expect(openAccountSocket).toHaveBeenCalledTimes(1);
  expect(apiRequest).toHaveBeenCalledTimes(1);
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
  client.clear();
});

it("reconciles missed settings edits on focus even when the laptop socket still looks open", async () => {
  const client = createQueryClient();
  const keys = ["sources", "paymentMethods", "transactionCategories"];
  const read = vi.fn(async () => ["mobile edit"]);
  const views = keys.map(key => new QueryObserver(client, {
    queryKey: [key, "alice"], initialData: ["original"], staleTime: 30_000, queryFn: read,
  }));
  const detach = views.map(view => view.subscribe(() => {}));
  vi.mocked(openAccountSocket).mockImplementation(() => new Promise(() => {}));
  vi.mocked(apiRequest).mockResolvedValue({ revision: "1" });
  const stop = watchAccount(client, "alice");
  try {
    await vi.waitFor(() => expect(openAccountSocket).toHaveBeenCalledTimes(1));
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(3));
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith("/changes", { signal: expect.any(AbortSignal) });
    for (const view of views) expect(view.getCurrentResult().data).toEqual(["mobile edit"]);
    const deliver = vi.mocked(openAccountSocket).mock.calls[0][1];
    await deliver("2");
    await deliver("1");
    await deliver("2");
    expect(read).toHaveBeenCalledTimes(6);
    expect(openAccountSocket).toHaveBeenCalledTimes(1);
  } finally {
    stop();
    detach.forEach(off => off());
    client.clear();
  }
});

it("checks one revision for every visible page and skips unchanged data, hidden tabs and logout", async () => {
  vi.useFakeTimers();
  const client = createQueryClient();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const keys = [
    ["dashboard", "alice", "UTC"], ["availability", "alice", "2026-12", "UTC"],
    ["budgets", "alice", "2026-12", "UTC"], ["transactions", "alice", 2, 25, { type: "income" }],
    ["transfers", "alice"], ["plans", "alice"], ["plans", "alice", "plan1"],
    ["savings-goals", "alice"], ["savings-goals", "alice", "goal1", 2],
    ["loans", "alice"], ["investments", "alice"], ["schedules", "alice"],
    ["schedule-notifications", "alice"], ["favorites", "alice"], ["auditLogs", "alice", "", 0],
    ["sources", "alice"], ["paymentMethods", "alice"], ["transactionCategories", "alice"],
  ];
  const read = vi.fn(async () => "latest");
  const views = keys.map(queryKey => new QueryObserver(client, {
    queryKey, initialData: "old", staleTime: Infinity, queryFn: read,
  }));
  const detach = views.map(view => view.subscribe(() => {}));
  vi.mocked(openAccountSocket).mockImplementation(() => new Promise(() => {}));
  vi.mocked(apiRequest).mockResolvedValue({ revision: "3" });
  const stop = watchAccount(client, "alice");
  try {
    await vi.advanceTimersByTimeAsync(30_000);
    expect(apiRequest).toHaveBeenCalledTimes(1);
    for (const view of views) expect(view.getCurrentResult().data).toBe("latest");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenCalledTimes(keys.length);
    hidden.mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(apiRequest).toHaveBeenCalledTimes(2);
    stop();
    hidden.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(apiRequest).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    hidden.mockRestore();
    detach.forEach(off => off());
    client.clear();
    vi.useRealTimers();
  }
});

it("refreshes profile, appearance, admin lists and audit on account-only changes", async () => {
  const client = createQueryClient();
  const accountKeys = [["adminUsers", 0, 25], ["adminUsers", "directory"], ["appearance", "alice"], ["auditLogs", "alice", "", 0]];
  const read = vi.fn(async () => "updated");
  const views = accountKeys.map(queryKey => new QueryObserver(client, {
    queryKey, initialData: "old", staleTime: Infinity, queryFn: read,
  }));
  const detach = views.map(view => view.subscribe(() => {}));
  client.setQueryData(["transactions", "alice", 0], []);
  vi.mocked(openAccountSocket).mockImplementation(() => new Promise(() => {}));
  vi.mocked(apiRequest).mockResolvedValue({ id: "alice", name: "Alice", role: "ADMIN" });
  const stop = watchAccount(client, "alice");
  try {
    await vi.waitFor(() => expect(openAccountSocket).toHaveBeenCalledTimes(1));
    const deliver = vi.mocked(openAccountSocket).mock.calls[0][1];
    await deliver("0.2");
    expect(client.getQueryData(["auth", "currentUser"])).toMatchObject({ id: "alice", role: "admin" });
    for (const view of views) expect(view.getCurrentResult().data).toBe("updated");
    expect(client.getQueryState(["transactions", "alice", 0])?.isInvalidated).toBe(false);
  } finally {
    stop();
    detach.forEach(off => off());
    client.clear();
  }
});

it("reads visible account data directly when both sync channels fail and stops after recovery", async () => {
  vi.useFakeTimers();
  const client = createQueryClient();
  const read = vi.fn(async () => ["new source"]);
  const other = vi.fn(async () => []);
  const view = new QueryObserver(client, {
    queryKey: ["sources", "alice"], queryFn: read, initialData: ["old source"], initialDataUpdatedAt: 1, staleTime: Infinity,
  });
  const detach = view.subscribe(() => {});
  const detachOther = new QueryObserver(client, {
    queryKey: ["sources", "bob"], queryFn: other, initialData: [], staleTime: Infinity,
  }).subscribe(() => {});
  vi.mocked(openAccountSocket).mockRejectedValue(new Error("Socket blocked"));
  vi.mocked(apiRequest).mockRejectedValue(new Error("Feed unavailable"));
  const stop = watchAccount(client, "alice");
  try {
    await vi.advanceTimersByTimeAsync(5000);
    expect(view.getCurrentResult().data).toEqual(["new source"]);
    expect(read).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(100);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(42_000);
    expect(read).toHaveBeenCalledTimes(3);
    expect(other).not.toHaveBeenCalled();
    vi.mocked(apiRequest).mockResolvedValue({ revision: "0" });
    vi.mocked(openAccountSocket).mockImplementation(async (_signal, apply) => {
      await apply("0");
      return new Promise(() => {});
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(read).toHaveBeenCalledTimes(3);
  } finally {
    stop();
    detach();
    detachOther();
    client.clear();
    vi.useRealTimers();
  }
});

it("releases hidden and idle connections and resumes once on interaction", async () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const client = createQueryClient();
  vi.mocked(openAccountSocket).mockImplementation(() => new Promise(() => {}));
  vi.mocked(apiRequest).mockResolvedValue({ revision: "0" });
  const stop = watchAccount(client, "alice");
  try {
    await vi.advanceTimersByTimeAsync(1);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(vi.mocked(openAccountSocket).mock.calls[0][0].aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(apiRequest).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(301_000);
    expect(vi.mocked(openAccountSocket).mock.calls[1][0].aborted).toBe(true);
    const reads = vi.mocked(apiRequest).mock.calls.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(apiRequest).toHaveBeenCalledTimes(reads);
    window.dispatchEvent(new Event("keydown"));
    window.dispatchEvent(new Event("pointerdown"));
    expect(openAccountSocket).toHaveBeenCalledTimes(3);
  } finally {
    stop();
    hidden.mockRestore();
    vi.useRealTimers();
    client.clear();
  }
});
