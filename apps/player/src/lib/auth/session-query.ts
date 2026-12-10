"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { ShellSessionActor } from "@/components/layout/shell-contracts";

export interface PlayerIdentityActor extends ShellSessionActor {
  syntheticHandle?: string;
  mfaEnabled?: boolean;
  mfaVerified?: boolean;
  permissions?: readonly string[];
  locale?: string;
}

export type AuthSessionStatus = "authenticated" | "unauthenticated" | "expired" | "error";

export interface AuthSessionEnvelope {
  authenticated: boolean;
  actor: PlayerIdentityActor | null;
  status: AuthSessionStatus;
}

/** Chaves centralizadas de cache para identidade e conta do Player (evita colisão entre consumidores). */
export const AUTH_QUERY_KEYS = {
  all: ["auth"] as const,
  session: ["auth", "session"] as const,
  pamProfile: ["pam", "profile"] as const,
  pamSessions: ["pam", "sessions"] as const,
  pamActivity: ["pam", "activity"] as const,
  pamPrivacy: ["pam", "privacy"] as const,
  pamLimits: ["pam", "limits"] as const,
} as const;

const UNAUTHENTICATED_SESSION: AuthSessionEnvelope = {
  authenticated: false,
  actor: null,
  status: "unauthenticated",
};

function isValidActorPayload(raw: unknown): raw is PlayerIdentityActor {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.trim().length > 0 &&
    typeof candidate.email === "string" &&
    typeof candidate.role === "string"
  );
}

/** Normaliza payload de `/api/auth/me` para um contrato único e seguro mesmo diante de respostas parciais. */
export function parseAuthSessionPayload(raw: unknown): AuthSessionEnvelope {
  if (!raw || typeof raw !== "object") {
    return UNAUTHENTICATED_SESSION;
  }
  const obj = raw as Record<string, unknown>;
  const actorRaw = "actor" in obj ? obj.actor : obj;
  if (!isValidActorPayload(actorRaw)) {
    return UNAUTHENTICATED_SESSION;
  }
  const displayName =
    typeof actorRaw.displayName === "string" && actorRaw.displayName.trim().length > 0
      ? actorRaw.displayName.trim()
      : actorRaw.email.split("@")[0] || "Jogador";
  return {
    authenticated: true,
    actor: {
      ...actorRaw,
      displayName,
    },
    status: "authenticated",
  };
}

export async function fetchAuthSession(): Promise<AuthSessionEnvelope> {
  try {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    if (!res.ok) {
      // Corpo não lido deixa a requisição pendente no navegador (prende conexão e impede network idle).
      void res.body?.cancel().catch(() => undefined);
      const expired = res.status === 401 || res.status === 403;
      return { authenticated: false, actor: null, status: expired ? "expired" : "error" };
    }
    const json: unknown = await res.json().catch(() => null);
    if (!json) {
      return { authenticated: false, actor: null, status: "error" };
    }
    return parseAuthSessionPayload(json);
  } catch {
    return { authenticated: false, actor: null, status: "error" };
  }
}

export function useAuthSession(enabled = true) {
  return useQuery<AuthSessionEnvelope>({
    queryKey: AUTH_QUERY_KEYS.session,
    queryFn: fetchAuthSession,
    staleTime: 20_000,
    retry: false,
    enabled,
  });
}

/** Retorna `undefined` enquanto carrega, `null` se não autenticado/expirado ou o ator normalizado. */
export function useCanonicalSessionActor(enabled = true): PlayerIdentityActor | null | undefined {
  const query = useAuthSession(enabled);
  if (query.isPending) return undefined;
  return query.data?.actor ?? null;
}

export async function invalidateAuthSession(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.session }),
    queryClient.invalidateQueries({ queryKey: ["auth", "me"] }),
    queryClient.invalidateQueries({ queryKey: ["wallet"] }),
  ]);
}

/**
 * Troca de identidade (login, cadastro, MFA, logout): descarta dados da conta anterior antes de
 * revalidar a sessão, para que saldo e dados PAM de uma conta nunca apareçam em outra.
 */
export async function resetIdentitySession(queryClient: QueryClient): Promise<void> {
  queryClient.removeQueries({ queryKey: ["wallet"] });
  queryClient.removeQueries({ queryKey: ["pam"] });
  queryClient.removeQueries({ queryKey: ["history"] });
  await invalidateAuthSession(queryClient);
}
