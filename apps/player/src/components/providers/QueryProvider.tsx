"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { ToastRegion } from "@/components/ui/ToastRegion";
import { useCanonicalSessionActor } from "@/lib/auth/session-query";
import { useUiStore } from "@/stores/ui-store";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const hydrateThemeFromStorage = useUiStore((s) => s.hydrateThemeFromStorage);
  const hydratePreferencesFromStorage = useUiStore((s) => s.hydratePreferencesFromStorage);

  useEffect(() => {
    hydrateThemeFromStorage();
    hydratePreferencesFromStorage();
  }, [hydratePreferencesFromStorage, hydrateThemeFromStorage]);

  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesOwnerSync />
      {children}
      <ToastRegion />
    </QueryClientProvider>
  );
}

/** Vincula as preferências privadas (favoritos, recentes, notificações, avatar) à identidade ativa. */
function PreferencesOwnerSync() {
  const actor = useCanonicalSessionActor();
  const setPreferencesOwner = useUiStore((s) => s.setPreferencesOwner);
  useEffect(() => {
    if (actor !== undefined) setPreferencesOwner(actor?.id ?? null);
  }, [actor, setPreferencesOwner]);
  return null;
}
