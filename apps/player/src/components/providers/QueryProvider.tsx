"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ToastRegion } from "@/components/ui/ToastRegion";
import { fetchPreferences, patchPreferences, PLAYER_SERVICES_KEYS } from "@/lib/account/player-services-client";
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

/** Vincula e sincroniza preferências da conta com isolamento estrito por identidade autenticada. */
function PreferencesOwnerSync() {
  // Só observa a sessão (enabled=false): disparar a query na raiz antecipa dados e quebra a hidratação dos filhos.
  const actor = useCanonicalSessionActor(false);
  const actorId = actor?.id ?? null;
  const setPreferencesOwner = useUiStore((s) => s.setPreferencesOwner);
  const applyServerPreferences = useUiStore((s) => s.applyServerPreferences);
  const favoriteIds = useUiStore((s) => s.favoriteIds);
  const recentGameIds = useUiStore((s) => s.recentGameIds);
  const hydratedOwnerRef = useRef<string | null>(null);
  const lastPushedSigRef = useRef<string>("");

  useEffect(() => {
    if (actor !== undefined) setPreferencesOwner(actorId);
    if (!actorId) hydratedOwnerRef.current = null;
  }, [actor, actorId, setPreferencesOwner]);

  const prefsQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.preferences(actorId),
    queryFn: fetchPreferences,
    enabled: Boolean(actorId),
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (!actorId || !prefsQuery.data?.preferences) return;
    applyServerPreferences(actorId, prefsQuery.data.preferences);
    lastPushedSigRef.current = JSON.stringify({
      f: prefsQuery.data.preferences.favoriteIds,
      r: prefsQuery.data.preferences.recentGameIds,
    });
    hydratedOwnerRef.current = actorId;
  }, [actorId, applyServerPreferences, prefsQuery.data]);

  useEffect(() => {
    if (!actorId || hydratedOwnerRef.current !== actorId) return;
    const sig = JSON.stringify({ f: favoriteIds, r: recentGameIds });
    if (sig === lastPushedSigRef.current) return;
    const timer = setTimeout(() => {
      lastPushedSigRef.current = sig;
      void patchPreferences({ favoriteIds, recentGameIds }).catch(() => {
        // Ignora falha transitória sem interromper navegação
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [actorId, favoriteIds, recentGameIds]);

  return null;
}
