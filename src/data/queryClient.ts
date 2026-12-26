import { QueryClient } from "@tanstack/react-query";

export const queryKeys = {
  currentUser: ["auth", "currentUser"] as const,
  usernameAvailability: (username: string) => ["auth", "usernameAvailability", username] as const,
  sources: (userId: string) => ["sources", userId] as const,
  paymentMethods: (userId: string) => ["paymentMethods", userId] as const,
  transactionCategories: (userId: string) => ["transactionCategories", userId] as const,
  adminUsers: (page: number, size: number) => ["adminUsers", page, size] as const,
};

const cachedViews = ["dashboard", "availability", "budgets", "transactions", "plans",
  "transfers", "savings-goals", "loans", "investments", "schedules", "favorites"];

const financialKeys = new Set([...cachedViews, "sources", "paymentMethods", "transactionCategories", "schedule-notifications"]);

export function financialViews(userId: string) {
  return {
    predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
      queryKey[1] === userId && financialKeys.has(String(queryKey[0])),
  };
}

// A local write may affect cached views before its socket event arrives.
// Keep the visible view's existing success handler in charge of its refresh.
export function expireInactiveFinances(client: QueryClient, userId: string) {
  const filter = { ...financialViews(userId), type: "inactive" as const };
  void client.cancelQueries(filter);
  void client.invalidateQueries({ ...filter, refetchType: "none" });
}

export function createQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      // Discard mutation inputs and unlisted queries as soon as they become inactive.
      mutations: { gcTime: 0 },
      queries: {
        gcTime: 0,
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  });

  // Keep only user-scoped financial views in memory between route changes.
  // Live revision events invalidate these immediately, even during the fresh window.
  for (const key of cachedViews) {
    client.setQueryDefaults([key], { staleTime: 30_000, gcTime: 120_000 });
  }
  return client;
}

export function clearSessionCache(client: QueryClient) {
  // Keep the mounted auth observer. The caller replaces its value synchronously.
  const current = client.getQueryCache().find({ queryKey: queryKeys.currentUser, exact: true });
  client.removeQueries({ predicate: query => query !== current });
  client.getMutationCache().clear();
}
