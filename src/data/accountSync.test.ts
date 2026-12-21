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
  // Simulate mounted views. Inactive queries are now collected immediately.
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
  // Simulate mounted views. Inactive queries are now collected immediately.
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
  // Simulate mounted views. Inactive queries are now collected immediately.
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
  const { unmount } = renderHook(() => {
    useEffect(() => watchAccount(client, "alice"), []);
  }, { wrapper: StrictMode });
  await vi.waitFor(() => expect(openAccountSocket).toHaveBeenCalledTimes(1));
  const [signal] = vi.mocked(openAccountSocket).mock.calls[0];
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("online"));
  expect(openAccountSocket).toHaveBeenCalledTimes(1);
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
  client.clear();
});
