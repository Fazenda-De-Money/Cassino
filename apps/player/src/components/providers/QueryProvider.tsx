"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { ToastRegion } from "@/components/ui/ToastRegion";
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
      {children}
      <ToastRegion />
    </QueryClientProvider>
  );
}
