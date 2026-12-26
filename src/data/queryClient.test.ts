import { QueryObserver } from "@tanstack/react-query";
import { clearSessionCache, createQueryClient, queryKeys } from "./queryClient";

it("reuses fresh views, refreshes stale views in place and expires inactive data", async () => {
  vi.useFakeTimers();
  const client = createQueryClient();
  const queryKey = ["dashboard", "alice", "UTC"];
  const queryFn = vi.fn(async () => 123);
  const view = () => new QueryObserver(client, { queryKey, queryFn });
  try {
    await client.fetchQuery({ queryKey, queryFn });
    await vi.advanceTimersByTimeAsync(1000);
    const first = view();
    const leave = first.subscribe(() => {});
    expect(first.getCurrentResult().data).toBe(123);
    expect(queryFn).toHaveBeenCalledTimes(1);
    leave();
    await vi.advanceTimersByTimeAsync(30_000);
    const second = view();
    const stop = second.subscribe(() => {});
    expect(second.getCurrentResult()).toMatchObject({ data: 123, isPending: false, isFetching: true });
    expect(queryFn).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(client.getQueryState(queryKey)).toBeUndefined();
  } finally {
    client.clear();
    vi.useRealTimers();
  }
});

it("purges untagged queries, pending reads and mutation records on session change", async () => {
  const client = createQueryClient();
  const cache = client.getMutationCache();
  client.setQueryData(queryKeys.currentUser, null);
  client.setQueryData(["dashboard", "alice"], 123);
  client.setQueryData(["reports"], { amount: 500 });
  await cache.build(client, { mutationFn: async (value: number) => value }).execute(500);
  expect(cache.getAll()).toHaveLength(1);
  const pending = client.fetchQuery({ queryKey: ["loans"], queryFn: () => new Promise(() => {}) });
  clearSessionCache(client);
  await expect(pending).rejects.toThrow();
  expect(cache.getAll()).toHaveLength(0);
  expect(client.getQueryCache().getAll().map(q => q.queryKey)).toEqual([queryKeys.currentUser]);
});
