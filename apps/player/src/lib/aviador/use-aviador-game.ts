"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import type { AviadorRoundView, AviadorSeedReveal, AviadorState } from "./contracts";
import {
  AVIADOR_DEFAULT_AUTO_TARGET_X100,
  AVIADOR_DEFAULT_GROWTH_PER_MS,
  AVIADOR_DEFAULT_STAKE_MINOR,
  formatMultiplierX100,
  multiplierX100At,
  payoutForX100,
} from "./flight-math";
import { formatFcredMinor } from "@/lib/format/fcred";

export type AviadorConnection =
  | { status: "loading" }
  | { status: "ready"; state: AviadorState }
  | { status: "unauthenticated" }
  | { status: "unavailable"; code: string; message: string };

export type AviadorWallet =
  | { status: "loading" }
  | { status: "ok"; availableMinor: number }
  | { status: "unprovisioned" }
  | { status: "unavailable"; message: string };

export type FlightPhase = "idle" | "placing" | "flying" | "cashing" | "resolved";
export type CashoutMode = "manual" | "auto";

export interface AviadorHistoryEntry {
  roundId: string;
  stakeMinor: number;
  payoutMinor: number;
  crashX100: number;
  cashoutX100: number | null;
}

export interface AviadorAudioHooks {
  onTakeoff?: () => void;
  onCashout?: (cashoutX100: number) => void;
  onCrash?: () => void;
}

interface WalletResponse {
  walletProvisioned?: boolean;
  wallet: { available_balance: number } | null;
  detail?: string;
}

const LONG_POLL_WAIT_MS = 7_000;
const MAX_POLL_FAILURES = 4;
const DEMO_INITIAL_BALANCE_MINOR = 100_000;

const DEMO_AVIADOR_STATE: AviadorState = {
  limits: {
    minStakeMinor: 100,
    maxStakeMinor: 100_000,
    minCashoutX100: 101,
    maxCashoutX100: 100_000,
  },
  seed: {
    serverSeedHash: "d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1",
    clientSeed: "nobrebet-demo-local",
  },
  activeRound: null,
};

function drawDemoCrashX100(): number {
  const buf = new Uint32Array(1);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(buf);
  } else {
    buf[0] = Math.floor(Math.random() * 0xffffffff);
  }
  const u = Math.max(0.0001, (buf[0]! + 1) / 4294967296);
  const raw = Math.floor(96 / u);
  return Math.max(101, Math.min(2500, raw));
}

function clientEpochNow(): number {
  return typeof performance !== "undefined" ? performance.timeOrigin + performance.now() : Date.now();
}

function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(id);
      resolve();
    });
  });
}

function messageFrom(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback;
}

/** Hash SHA-256 (hex) dos bytes de uma semente revelada em hex — o mesmo cálculo do compromisso do motor. */
export async function sha256OfHexSeed(seedHex: string): Promise<string | null> {
  if (!/^(?:[0-9a-f]{2})+$/i.test(seedHex) || typeof crypto === "undefined" || !crypto.subtle) return null;
  const bytes = new Uint8Array(seedHex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Number.parseInt(seedHex.slice(i * 2, i * 2 + 2), 16);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function useAviadorGame(audio: AviadorAudioHooks = {}) {
  const [connection, setConnection] = useState<AviadorConnection>({ status: "loading" });
  const [wallet, setWallet] = useState<AviadorWallet>({ status: "loading" });
  const [phase, setPhase] = useState<FlightPhase>("idle");
  const [round, setRound] = useState<AviadorRoundView | null>(null);
  const [stakeMinor, setStakeMinor] = useState<number>(AVIADOR_DEFAULT_STAKE_MINOR);
  const [mode, setMode] = useState<CashoutMode>("manual");
  const [autoTargetX100, setAutoTargetX100] = useState<number>(AVIADOR_DEFAULT_AUTO_TARGET_X100);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [history, setHistory] = useState<AviadorHistoryEntry[]>([]);
  const [seed, setSeed] = useState<AviadorState["seed"] | null>(null);
  const [reveal, setReveal] = useState<(AviadorSeedReveal & { hashMatches: boolean | null }) | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const offsetRef = useRef(0);
  const roundIdRef = useRef<string | null>(null);
  const settledRef = useRef(new Set<string>());
  const pollRef = useRef<AbortController | null>(null);
  const demoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const demoCrashX100Ref = useRef<number>(200);
  const demoModeRef = useRef(false);
  const demoBalanceRef = useRef(DEMO_INITIAL_BALANCE_MINOR);
  const demoNonceRef = useRef(0);
  const audioRef = useRef(audio);
  useEffect(() => {
    audioRef.current = audio;
  });

  const enterDemoMode = useCallback(() => {
    demoModeRef.current = true;
    setDemoMode(true);
    setConnection({ status: "ready", state: DEMO_AVIADOR_STATE });
    setSeed(DEMO_AVIADOR_STATE.seed);
    setWallet({ status: "ok", availableMinor: demoBalanceRef.current });
    setError(null);
  }, []);

  const refreshWallet = useCallback(async () => {
    try {
      const res = await playerFetch<WalletResponse>("/api/wallet");
      if (!res.walletProvisioned || !res.wallet) {
        setWallet({ status: "unprovisioned" });
      } else {
        setWallet({ status: "ok", availableMinor: res.wallet.available_balance });
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setConnection({ status: "unauthenticated" });
        return;
      }
      setWallet({ status: "unavailable", message: messageFrom(err, "Saldo indisponível no momento.") });
    }
  }, []);

  const syncClock = useCallback((view: AviadorRoundView, sentAt: number, receivedAt: number) => {
    offsetRef.current = view.serverNowUnixMs - (sentAt + receivedAt) / 2;
  }, []);

  /** Aplica a visão mais recente do voo atual; efeitos do desfecho rodam uma única vez por voo. */
  const applyRound = useCallback(
    (view: AviadorRoundView) => {
      if (roundIdRef.current !== null && view.roundId !== roundIdRef.current) return;
      setRound(view);
      // O voo traz o compromisso vigente da sessão: cobre a revelação feita em outra aba e a sessão
      // recriada pelo BFF depois de um reinício do motor.
      const { serverSeedHash, clientSeed } = view.fairness;
      setSeed((prev) =>
        prev && prev.serverSeedHash === serverSeedHash && prev.clientSeed === clientSeed
          ? prev
          : { serverSeedHash, clientSeed },
      );
      if (view.state === "IN_FLIGHT") return;
      if (settledRef.current.has(view.roundId)) return;
      settledRef.current.add(view.roundId);
      setPhase("resolved");

      const crashX100 = view.crashX100 ?? view.currentX100;
      const cashoutX100 = view.cashoutX100;
      setHistory((prev) =>
        [
          { roundId: view.roundId, stakeMinor: view.stakeMinor, payoutMinor: view.payoutMinor, crashX100, cashoutX100 },
          ...prev,
        ].slice(0, 12),
      );
      if (cashoutX100) {
        audioRef.current.onCashout?.(cashoutX100);
        setAnnouncement(
          `${view.resolution === "AUTO_CASHOUT" ? "Cash-out automático" : "Cash-out"} a ${formatMultiplierX100(cashoutX100)}: ${formatFcredMinor(view.payoutMinor)}.`,
        );
      } else {
        audioRef.current.onCrash?.();
        setAnnouncement(`Fim do voo a ${formatMultiplierX100(crashX100)}. Aposta de ${formatFcredMinor(view.stakeMinor)} não retornou.`);
      }
      if (view.state !== "SETTLED") {
        setError("O resultado foi selado, mas a liquidação no Financial Core ficou pendente; ela será reconciliada.");
      }
      if (!demoModeRef.current) {
        void refreshWallet();
      }
    },
    [refreshWallet],
  );

  const followFlight = useCallback(
    async (roundId: string) => {
      pollRef.current?.abort();
      const ctl = new AbortController();
      pollRef.current = ctl;
      let failures = 0;
      while (!ctl.signal.aborted) {
        try {
          const res = await playerFetch<{ round: AviadorRoundView }>(
            `/api/aviador/rounds/${encodeURIComponent(roundId)}?wait_ms=${LONG_POLL_WAIT_MS}`,
            { signal: ctl.signal },
          );
          if (ctl.signal.aborted) return;
          failures = 0;
          applyRound(res.round);
          if (res.round.state !== "IN_FLIGHT") return;
        } catch (err) {
          if (ctl.signal.aborted) return;
          if (err instanceof ApiClientError && err.status === 401) {
            setConnection({ status: "unauthenticated" });
            return;
          }
          failures += 1;
          if (failures >= MAX_POLL_FAILURES) {
            setError("Perdemos o acompanhamento do voo. O Game Engine conclui e liquida o voo mesmo assim; recarregue para ver o saldo.");
            setPhase("resolved");
            return;
          }
          await sleep(500 * failures, ctl.signal);
        }
      }
    },
    [applyRound],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const sentAt = clientEpochNow();
      try {
        const state = await playerFetch<AviadorState>("/api/aviador/state");
        if (cancelled) return;
        setConnection({ status: "ready", state });
        setSeed(state.seed);
        if (state.activeRound) {
          syncClock(state.activeRound, sentAt, clientEpochNow());
          roundIdRef.current = state.activeRound.roundId;
          setStakeMinor(state.activeRound.stakeMinor);
          setRound(state.activeRound);
          setPhase("flying");
          void followFlight(state.activeRound.roundId);
        }
        void refreshWallet();
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiClientError && err.status === 401) {
          setConnection({ status: "unauthenticated" });
          return;
        }
        enterDemoMode();
      }
    })();
    return () => {
      cancelled = true;
      pollRef.current?.abort();
      if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
    };
  }, [enterDemoMode, followFlight, refreshWallet, syncClock]);

  const placeBet = useCallback(async () => {
    if (phase === "placing" || phase === "flying" || phase === "cashing") return;
    setError(null);
    if (demoModeRef.current) {
      if (demoBalanceRef.current < stakeMinor) {
        demoBalanceRef.current = DEMO_INITIAL_BALANCE_MINOR;
      }
      demoBalanceRef.current -= stakeMinor;
      setWallet({ status: "ok", availableMinor: demoBalanceRef.current });
      const now = clientEpochNow();
      offsetRef.current = 0;
      const crashX100 = drawDemoCrashX100();
      demoCrashX100Ref.current = crashX100;
      const crashAtMs = Math.max(250, Math.round(Math.log(crashX100 / 100) / AVIADOR_DEFAULT_GROWTH_PER_MS));
      const targetX100 = mode === "auto" ? autoTargetX100 : null;
      const autoHits = targetX100 !== null && targetX100 <= crashX100;
      const resolveAtMs = autoHits
        ? Math.max(150, Math.round(Math.log(targetX100 / 100) / AVIADOR_DEFAULT_GROWTH_PER_MS))
        : crashAtMs;
      demoNonceRef.current += 1;
      const roundId = `demo-avi-${newRequestId()}`;
      roundIdRef.current = roundId;
      const baseView: AviadorRoundView = {
        roundId,
        state: "IN_FLIGHT",
        stakeMinor,
        payoutMinor: 0,
        curve: "exp_v1",
        growthPerMs: AVIADOR_DEFAULT_GROWTH_PER_MS,
        minCashoutX100: 101,
        startedAtUnixMs: now,
        serverNowUnixMs: now,
        elapsedMs: 0,
        currentX100: 100,
        autoCashoutX100: targetX100,
        resolution: null,
        cashoutX100: null,
        resolvedAtMs: null,
        crashX100: null,
        crashAtMs: null,
        fairness: {
          modelVersion: "demo-v1",
          serverSeedHash: DEMO_AVIADOR_STATE.seed.serverSeedHash,
          clientSeed: DEMO_AVIADOR_STATE.seed.clientSeed,
          nonce: demoNonceRef.current,
          outcomeIntegrityHash: null,
        },
      };
      setRound(baseView);
      setPhase("flying");
      audioRef.current.onTakeoff?.();
      setAnnouncement(
        `Decolou com aposta de ${formatFcredMinor(stakeMinor)}${targetX100 ? `, cash-out automático em ${formatMultiplierX100(targetX100)}` : ""}.`,
      );
      if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
      demoTimerRef.current = setTimeout(() => {
        if (roundIdRef.current !== roundId || settledRef.current.has(roundId)) return;
        const payout = autoHits && targetX100 ? payoutForX100(stakeMinor, targetX100) : 0;
        if (payout > 0) {
          demoBalanceRef.current += payout;
          setWallet({ status: "ok", availableMinor: demoBalanceRef.current });
        }
        applyRound({
          ...baseView,
          state: "SETTLED",
          payoutMinor: payout,
          resolution: autoHits ? "AUTO_CASHOUT" : "CRASHED",
          cashoutX100: autoHits ? targetX100 : null,
          crashX100,
          crashAtMs,
          resolvedAtMs: resolveAtMs,
          currentX100: autoHits && targetX100 ? targetX100 : crashX100,
        });
      }, resolveAtMs);
      return;
    }
    setPhase("placing");
    const sentAt = clientEpochNow();
    try {
      const res = await playerFetch<{ round: AviadorRoundView }>("/api/aviador/rounds", {
        method: "POST",
        body: JSON.stringify({
          requestId: newRequestId(),
          stakeMinor,
          autoCashoutX100: mode === "auto" ? autoTargetX100 : null,
        }),
      });
      syncClock(res.round, sentAt, clientEpochNow());
      roundIdRef.current = res.round.roundId;
      setWallet((prev) => (prev.status === "ok" ? { ...prev, availableMinor: prev.availableMinor - stakeMinor } : prev));
      if (res.round.state === "IN_FLIGHT") {
        setRound(res.round);
        setPhase("flying");
        audioRef.current.onTakeoff?.();
        setAnnouncement(
          `Decolou com aposta de ${formatFcredMinor(stakeMinor)}${mode === "auto" ? `, cash-out automático em ${formatMultiplierX100(autoTargetX100)}` : ""}.`,
        );
        void followFlight(res.round.roundId);
      } else {
        applyRound(res.round);
      }
    } catch (err) {
      setPhase(roundIdRef.current ? "resolved" : "idle");
      if (err instanceof ApiClientError && err.status === 401) {
        setConnection({ status: "unauthenticated" });
        return;
      }
      setError(messageFrom(err, "Não foi possível decolar agora."));
      void refreshWallet();
    }
  }, [applyRound, autoTargetX100, followFlight, mode, phase, refreshWallet, stakeMinor, syncClock]);

  const cashOut = useCallback(async () => {
    const current = round;
    if (phase !== "flying" || !current || current.state !== "IN_FLIGHT") return;
    setError(null);
    if (demoModeRef.current) {
      if (demoTimerRef.current) clearTimeout(demoTimerRef.current);
      const elapsedMs = Math.max(0, clientEpochNow() - current.startedAtUnixMs);
      const liveX100 = Math.max(101, multiplierX100At(elapsedMs, current.growthPerMs));
      const crashX100 = demoCrashX100Ref.current;
      const won = liveX100 <= crashX100;
      const payout = won ? payoutForX100(current.stakeMinor, liveX100) : 0;
      if (payout > 0) {
        demoBalanceRef.current += payout;
        setWallet({ status: "ok", availableMinor: demoBalanceRef.current });
      }
      applyRound({
        ...current,
        state: "SETTLED",
        payoutMinor: payout,
        resolution: won ? "MANUAL_CASHOUT" : "CRASHED",
        cashoutX100: won ? liveX100 : null,
        crashX100,
        resolvedAtMs: elapsedMs,
        currentX100: won ? liveX100 : crashX100,
      });
      return;
    }
    setPhase("cashing");
    try {
      const res = await playerFetch<{ round: AviadorRoundView }>(
        `/api/aviador/rounds/${encodeURIComponent(current.roundId)}/cashout`,
        { method: "POST" },
      );
      applyRound(res.round);
      if (res.round.state === "IN_FLIGHT") setPhase("flying");
    } catch (err) {
      setPhase((prev) => (prev === "cashing" ? "flying" : prev));
      setError(messageFrom(err, "O cash-out não foi aceito; o voo continua."));
    }
  }, [applyRound, phase, round]);

  const revealSeed = useCallback(async () => {
    if (phase === "placing" || phase === "flying" || phase === "cashing") return;
    setRevealing(true);
    setError(null);
    try {
      const res = await playerFetch<AviadorSeedReveal>("/api/aviador/seed/reveal", { method: "POST" });
      const digest = await sha256OfHexSeed(res.revealedServerSeed);
      setReveal({ ...res, hashMatches: digest === null ? null : digest === res.revealedServerSeedHash });
      setSeed(res.next);
    } catch (err) {
      setError(messageFrom(err, "Não foi possível revelar a semente agora."));
    } finally {
      setRevealing(false);
    }
  }, [phase]);

  /** Milissegundos de voo no relógio do servidor (o motor decide tudo por esse relógio). */
  const serverElapsedMs = useCallback((view: AviadorRoundView) => clientEpochNow() + offsetRef.current - view.startedAtUnixMs, []);

  return {
    connection,
    wallet,
    phase,
    round,
    stakeMinor,
    setStakeMinor,
    mode,
    setMode,
    autoTargetX100,
    setAutoTargetX100,
    error,
    clearError: () => setError(null),
    announcement,
    history,
    seed,
    reveal,
    revealing,
    placeBet,
    cashOut,
    revealSeed,
    serverElapsedMs,
    demoMode,
    enterDemoMode,
  };
}
