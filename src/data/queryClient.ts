import { QueryClient } from "@tanstack/react-query";

export const queryKeys = {
  currentUser: ["auth", "currentUser"] as const,
  usernameAvailability: (username: string) => ["auth", "usernameAvailability", username] as const,
  sources: (userId: string) => ["sources", userId] as const,
  paymentMethods: (userId: string) => ["paymentMethods", userId] as const,
  transactionCategories: (userId: string) => ["transactionCategories", userId] as const,
  adminUsers: (page: number, size: number) => ["adminUsers", page, size] as const,
};

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // Discard inactive records on the next GC tick, including mutation inputs.
      mutations: { gcTime: 0 },
      queries: {
        gcTime: 0,
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  });
}

export function clearSessionCache(client: QueryClient) {
  // Keep the mounted auth observer. The caller replaces its value synchronously.
  const current = client.getQueryCache().find({ queryKey: queryKeys.currentUser, exact: true });
  client.removeQueries({ predicate: query => query !== current });
  client.getMutationCache().clear();
}
