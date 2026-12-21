import { useEffect, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ThemeContext, useTheme, type ThemeMode } from "@/hooks/useTheme/useTheme";
import { apiRequest } from "@/services/apiClient/apiClient";
import { getSession } from "@/services/sessionState/sessionState";
import type { AccentId } from "./accents/accents";

type Appearance = { mode?: ThemeMode; accent?: AccentId };
const path = "/profile/appearance";

export default function AccountAppearance({ userId, children }: { userId: string; children: ReactNode }) {
  const theme = useTheme();
  const { setMode, setAccent } = theme;
  const client = useQueryClient();
  const session = getSession();
  const queryKey = ["appearance", userId];
  const meta = { requiresAuth: true, showGlobalLoader: false };
  const preferences = useQuery({
    queryKey, meta, enabled: !!session,
    queryFn: ({ signal }) => apiRequest<Appearance>(path, { signal }),
    retry: 2,
  });
  const save = useMutation({
    meta, scope: { id: "appearance-" + userId },
    mutationFn: (body: Appearance) => {
      if (!session || getSession() !== session) throw new Error("Session changed");
      return apiRequest<Appearance>(path, { method: "PATCH", body });
    },
    onSettled: () => {
      if (getSession() === session) return client.invalidateQueries({ queryKey });
    },
  });

  // Applying a remote preference must never send it back as another edit.
  useEffect(() => {
    if (!preferences.data || save.isPending) return;
    if (preferences.data.mode) setMode(preferences.data.mode);
    if (preferences.data.accent) setAccent(preferences.data.accent);
  }, [preferences.data, save.isPending, setMode, setAccent]);

  function changeMode(mode: ThemeMode) {
    setMode(mode);
    if (session) save.mutate({ mode });
  }

  return <ThemeContext.Provider value={{
    ...theme,
    setMode: changeMode,
    toggleTheme: () => changeMode(theme.isDark ? "light" : "dark"),
    setAccent: accent => {
      setAccent(accent);
      if (session) save.mutate({ accent });
    },
  }}>
    {children}
    {save.isError && <p role="alert" className="fixed bottom-4 left-4 z-50 rounded-lg bg-surface p-3 text-danger">
      Could not save appearance. <button onClick={() => save.mutate(save.variables)}>Retry</button>
    </p>}
  </ThemeContext.Provider>;
}
