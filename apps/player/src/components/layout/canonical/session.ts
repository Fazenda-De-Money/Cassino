"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import type { ShellSessionActor } from "@/components/layout/shell-contracts";
import { readCsrfToken } from "@/lib/client/api";

async function fetchSessionActor(): Promise<ShellSessionActor | null> {
  const res = await fetch("/api/auth/me", { cache: "no-store" });
  if (!res.ok) return null;
  const json = (await res.json()) as { actor?: ShellSessionActor };
  return json.actor ?? null;
}

/** Sessão real do Player (somente leitura via /api/auth/me). `undefined` = ainda carregando. */
export function useSessionActor(enabled = true) {
  const { data, isPending } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: fetchSessionActor,
    staleTime: 20_000,
    enabled,
  });
  return isPending ? undefined : (data ?? null);
}

/** Encerra a sessão pelo endpoint oficial e volta ao login. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", headers: { "x-csrf-token": readCsrfToken() } });
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      router.push("/login");
    }
  }, [queryClient, router]);
}

export function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}
