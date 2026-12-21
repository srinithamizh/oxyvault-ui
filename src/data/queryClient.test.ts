import { QueryObserver } from "@tanstack/react-query";
import { clearSessionCache, createQueryClient, queryKeys } from "./queryClient";

it("discards financial records once the last view unsubscribes", async () => {
  const client = createQueryClient();
  const queryKey = ["dashboard", "alice"];
  const view = new QueryObserver(client, { queryKey, initialData: 123, staleTime: Infinity });
  const stop = view.subscribe(() => {});
  await new Promise(resolve => setTimeout(resolve, 5));
  expect(client.getQueryData(queryKey)).toBe(123);
  stop();
  await vi.waitFor(() => expect(client.getQueryState(queryKey)).toBeUndefined());
});

it("purges untagged queries, pending reads and mutation records on session change", async () => {
  const client = createQueryClient();
  const cache = client.getMutationCache();
  client.setQueryData(queryKeys.currentUser, null);
  client.setQueryData(["reports"], { amount: 500 });
  await cache.build(client, { mutationFn: async (value: number) => value }).execute(500);
  expect(cache.getAll()).toHaveLength(1);
  const pending = client.fetchQuery({ queryKey: ["loans"], queryFn: () => new Promise(() => {}) });
  clearSessionCache(client);
  await expect(pending).rejects.toThrow();
  expect(cache.getAll()).toHaveLength(0);
  expect(client.getQueryCache().getAll().map(q => q.queryKey)).toEqual([queryKeys.currentUser]);
});
