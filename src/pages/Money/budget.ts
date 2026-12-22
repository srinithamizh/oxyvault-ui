import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { apiRequest } from "@/services/apiClient/apiClient";

export interface Budget {
  scope: string;
  name: string;
  amount: number;
  rollover: boolean;
  carried: number;
  spent: number;
  previous: number;
}

export function progress(row: Budget) {
  const limit = Math.round(row.amount * 100) + Math.round(row.carried * 100);
  const used = Math.round(row.spent * 100);
  return { limit: limit / 100, remaining: (limit - used) / 100, percent: Math.floor(100 * used / limit) };
}

export function useBudgets(month: string) {
  const { user } = useAuth();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return useQuery({
    queryKey: ["budgets", user?.id, month, timeZone], meta: { requiresAuth: true },
    enabled: !!user && !!month,
    queryFn: ({ signal }) => apiRequest<Budget[]>("/budgets", { signal, auth: true, query: { month, timeZone } }),
  });
}
