"use client";

import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { formatFcredMinor } from "@/lib/format/fcred";

/** Contrato de leitura já existente (GET /api/wallet). O frontend nunca é fonte de verdade do saldo. */
interface WalletPayload {
  status: "CONNECTED" | "DEGRADED" | "UNAVAILABLE" | "DISCONNECTED" | "MISCONFIGURED";
  walletProvisioned: boolean;
  wallet: { available_balance: number } | null;
}

export type WalletState =
  | { kind: "WALLET_LOADING" }
  | { kind: "WALLET_AVAILABLE"; label: string }
  | { kind: "WALLET_UNAVAILABLE" }
  | { kind: "WALLET_ERROR" };

/** `ownerId` entra na chave de cache: o saldo de uma identidade nunca é servido para outra. */
export function useWalletState(enabled: boolean, ownerId: string | null): { state: WalletState; retry: () => void } {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["wallet", ownerId],
    queryFn: () => playerFetch<WalletPayload>("/api/wallet"),
    retry: false,
    staleTime: 15_000,
    enabled: enabled && ownerId !== null,
  });
  const retry = () => void refetch();
  if (isPending) return { state: { kind: "WALLET_LOADING" }, retry };
  if (error) {
    const auth = error instanceof ApiClientError && (error.status === 401 || error.status === 403);
    return { state: { kind: auth ? "WALLET_UNAVAILABLE" : "WALLET_ERROR" }, retry };
  }
  if (!data?.wallet || !data.walletProvisioned || (data.status !== "CONNECTED" && data.status !== "DEGRADED")) {
    return { state: { kind: "WALLET_UNAVAILABLE" }, retry };
  }
  return { state: { kind: "WALLET_AVAILABLE", label: formatFcredMinor(data.wallet.available_balance) }, retry };
}

// Preferência visual (não é dado financeiro): ocultar o valor do saldo.
const HIDDEN_KEY = "eb:wallet:hidden";
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
export function useBalanceHidden(): [boolean, (v: boolean) => void] {
  const hidden = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(HIDDEN_KEY) === "1",
    () => false,
  );
  const set = (v: boolean) => {
    window.localStorage.setItem(HIDDEN_KEY, v ? "1" : "0");
    listeners.forEach((fn) => fn());
  };
  return [hidden, set];
}
