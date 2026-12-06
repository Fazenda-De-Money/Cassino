"use client";

import { useCallback, useSyncExternalStore } from "react";

export const SESSION_BALANCE_STORAGE_KEY = "cz_fcred_session_balance_v1";
export const SESSION_BALANCE_EVENT = "cz-fcred-balance-change";
export const INITIAL_SESSION_BALANCE_MINOR = 100000;

export function readSessionBalance(): number {
  if (typeof window === "undefined") return INITIAL_SESSION_BALANCE_MINOR;
  try {
    const saved = window.sessionStorage.getItem(SESSION_BALANCE_STORAGE_KEY);
    if (saved !== null) {
      const parsed = Number(saved);
      if (Number.isInteger(parsed) && parsed >= 0) return parsed;
    }
  } catch {
    // Ignora indisponibilidade de sessionStorage
  }
  return INITIAL_SESSION_BALANCE_MINOR;
}

export function subscribeSessionBalance(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SESSION_BALANCE_EVENT, cb);
  return () => window.removeEventListener(SESSION_BALANCE_EVENT, cb);
}

export function writeSessionBalance(nextMinor: number): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_BALANCE_STORAGE_KEY, String(Math.max(0, Math.round(nextMinor))));
    window.dispatchEvent(new Event(SESSION_BALANCE_EVENT));
  } catch {
    // Ignora indisponibilidade de sessionStorage
  }
}

export function useSessionBankroll() {
  const balanceMinor = useSyncExternalStore(
    subscribeSessionBalance,
    readSessionBalance,
    () => INITIAL_SESSION_BALANCE_MINOR,
  );

  const updateBalance = useCallback((updater: (prev: number) => number) => {
    const current = readSessionBalance();
    writeSessionBalance(Math.max(0, updater(current)));
  }, []);

  const debit = useCallback(
    (amountMinor: number) => {
      updateBalance((prev) => prev - Math.max(0, amountMinor));
    },
    [updateBalance],
  );

  const credit = useCallback(
    (amountMinor: number) => {
      updateBalance((prev) => prev + Math.max(0, amountMinor));
    },
    [updateBalance],
  );

  const refill = useCallback(() => {
    updateBalance((prev) => prev + INITIAL_SESSION_BALANCE_MINOR);
  }, [updateBalance]);

  return { balanceMinor, updateBalance, debit, credit, refill };
}
