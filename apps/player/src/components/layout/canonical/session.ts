"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { extractInitials } from "@/components/ui/Avatar";
import { invalidateAuthSession, useCanonicalSessionActor } from "@/lib/auth/session-query";
import { readCsrfToken } from "@/lib/client/api";

/** Sessão real do Player conectada ao contrato canônico `@/lib/auth/session-query`. */
export function useSessionActor(enabled = true) {
  return useCanonicalSessionActor(enabled);
}

/** Encerra a sessão pelo endpoint oficial e invalida o cache canônico. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", headers: { "x-csrf-token": readCsrfToken() } });
    } finally {
      await invalidateAuthSession(queryClient);
      router.push("/login");
    }
  }, [queryClient, router]);
}

export function initialsOf(name?: string | null) {
  return extractInitials(name) || "?";
}
