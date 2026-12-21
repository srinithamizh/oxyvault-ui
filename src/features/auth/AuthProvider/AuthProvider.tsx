import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthContext, type AuthContextValue } from "@/hooks/useAuth/useAuth";
import { ApiError, setUnauthorizedHandler } from "@/services/apiClient/apiClient";
import {
  loadCurrentUser,
  login as loginRequest,
  logout as logoutRequest,
  register as registerRequest,
  type AuthUser,
  type LoginInput,
} from "@/services/authService/authService";
import { clearSessionState, beginSession, getSession } from "@/services/sessionState/sessionState";
import { clearSessionCache, queryKeys } from "@/data/queryClient";

export interface AuthProviderProps {
  children: ReactNode;
  /** Overrides the restored session (used by tests). */
  initialUser?: AuthUser | null;
}

export default function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const currentUserQuery = useQuery({
    queryKey: queryKeys.currentUser,
    queryFn: async () => {
      try {
        const user = await loadCurrentUser();
        if (getSession()?.userId !== user.id) beginSession(user.id);
        return user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    retry: false,
    enabled: initialUser === undefined,
    staleTime: Infinity,
    initialData: initialUser ?? undefined,
    meta: { requiresAuth: true },
  });

  const clearSession = useCallback(() => {
    clearSessionState();
    clearSessionCache(queryClient);
    queryClient.setQueryData<AuthUser | null>(queryKeys.currentUser, null);
  }, [queryClient]);

  const logoutMutation = useMutation({ mutationFn: logoutRequest });

  // Keep passwords out of the mutation cache, including while the form is open.
  const login = useCallback(async (input: LoginInput) => {
    const session = await loginRequest(input);
    clearSessionCache(queryClient);
    beginSession(session.user.id);
    queryClient.setQueryData<AuthUser | null>(queryKeys.currentUser, session.user);
    return session.user;
  }, [queryClient]);

  const register = registerRequest;

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
    clearSession();
  }, [clearSession, logoutMutation]);

  // The backend rejected our token (expired or revoked): drop the session so the route guard shows /login.
  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const isInitializing = initialUser === undefined && currentUserQuery.isPending;
  const user: AuthUser | null = currentUserQuery.data ?? null;

  const value = useMemo<AuthContextValue>(
    () => ({ user, isInitializing, login, register, logout }),
    [user, isInitializing, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
