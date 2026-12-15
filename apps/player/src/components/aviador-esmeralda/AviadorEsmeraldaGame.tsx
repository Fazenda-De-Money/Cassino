"use client";

import { ArrowLeft, LogIn, Plane, Settings, ShieldCheck, TrendingUp, Volume2, VolumeX, Wallet } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CrashBetPanel } from "@/components/crash/CrashBetPanel";
import { CrashGameCanvas, type CrashSceneStatus } from "@/components/crash/CrashGameCanvas";
import { CrashHistoryBar } from "@/components/crash/CrashHistoryBar";
import { CrashRoundBetsPanel } from "@/components/crash/CrashRoundBetsPanel";
import {
  drawInitialLobbyOnline,
  drawMaxNpcWinners,
  driftLobbyOnline,
  generateRoundNpcPool,
  type SimulatedNpcBet,
} from "@/components/crash/npc-generator";
import { CrashSoundController } from "@/components/crash/CrashSoundController";
import { CrashWinPopups } from "@/components/crash/CrashWinPopups";
import { ProvablyFairModal } from "@/components/crash/ProvablyFairModal";
import type { AviadorRoundView } from "@/lib/aviador/contracts";
import {
  AVIADOR_DEFAULT_GROWTH_PER_MS,
  formatMultiplierX100,
} from "@/lib/aviador/flight-math";
import { useAviadorGame, type AviadorHistoryEntry } from "@/lib/aviador/use-aviador-game";
import { formatFcredMinor } from "@/lib/format/fcred";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";

const GAME_PATH = "/jogos/aviador-esmeralda";
const COUNTDOWN_MS = 5_000;
const CRASH_HOLD_MS = 1_800;
const EARLY_CASHOUT_THRESHOLD_X100 = 150; // <= 1.50x

interface AutonomousFlight {
  roundId: string;
  baseElapsedMs: number;
  startedAtPerfMs: number;
  crashAtMs: number;
  crashX100: number;
  isPostCashoutTail: boolean;
  roundSnapshot: AviadorRoundView;
}

interface AutonomousCrashBanner {
  roundId: string;
  crashX100: number;
  crashAtMs: number;
  roundSnapshot: AviadorRoundView;
}

function drawRoomCrashX100(teaseActive: boolean): number {
  if (teaseActive) {
    // 6.00x a 35.00x quando o efeito visual de tease dispara em modo demo/espectador
    const u = Math.pow(Math.random(), 1.35);
    return Math.round(600 + u * 2900);
  }
  const u = Math.max(0.002, Math.random());
  const raw = Math.floor(96 / u);
  return Math.max(105, Math.min(2500, raw));
}

function makeSpectatorRoundView(roundId: string, crashX100: number, crashAtMs: number): AviadorRoundView {
  return {
    roundId,
    state: "IN_FLIGHT",
    stakeMinor: 0,
    payoutMinor: 0,
    curve: "exp_v1",
    growthPerMs: AVIADOR_DEFAULT_GROWTH_PER_MS,
    minCashoutX100: 101,
    startedAtUnixMs: Date.now(),
    serverNowUnixMs: Date.now(),
    elapsedMs: 0,
    currentX100: 100,
    autoCashoutX100: null,
    resolution: null,
    cashoutX100: null,
    resolvedAtMs: null,
    crashX100,
    crashAtMs,
    fairness: {
      modelVersion: "spectator-demo",
      serverSeedHash: "0".repeat(64),
      clientSeed: "nobrebet-room",
      nonce: 0,
      outcomeIntegrityHash: null,
    },
  };
}

function Splash({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-8 text-center">
      <picture>
        <source
          type="image/webp"
          srcSet="/art/catalog/aviador-esmeralda/240.webp 240w, /art/catalog/aviador-esmeralda/480.webp 480w, /art/catalog/aviador-esmeralda/768.webp 768w"
          sizes="260px"
        />
        <img
          src="/art/catalog/aviador-esmeralda/480.webp"
          alt="Capa do Aviador Nobre: avião grafite e bronze sobre nuvens noturnas"
          width={240}
          height={300}
          className="h-auto w-48 rounded-2xl border border-[#34383E] shadow-2xl"
        />
      </picture>
      <p className="text-base font-extrabold text-[#E4B779]">{title}</p>
      {children}
    </div>
  );
}

export function AviadorEsmeraldaGame() {
  const returnHref = useGameReturnHref();
  const prefs = useDemoPreferences();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"bet" | "room">("bet");
  const [dismissedRoundId, setDismissedRoundId] = useState<string | null>(null);
  const [liveX100, setLiveX100] = useState(100);

  // Loop contínuo da sala: COUNTDOWN (5.0s) -> FLYING -> CRASHED (1.8s) -> COUNTDOWN
  const [inCountdown, setInCountdown] = useState(true);
  const [countdownMs, setCountdownMs] = useState(COUNTDOWN_MS);
  const [betQueued, setBetQueued] = useState(false);
  const [autoFlight, setAutoFlight] = useState<AutonomousFlight | null>(null);
  const [autoCrash, setAutoCrash] = useState<AutonomousCrashBanner | null>(null);
  const [roomHistory, setRoomHistory] = useState<AviadorHistoryEntry[]>([]);
  const [lobbyOnlineTotal, setLobbyOnlineTotal] = useState<number>(() => drawInitialLobbyOnline());
  const [npcBets, setNpcBets] = useState<SimulatedNpcBet[]>(() => generateRoundNpcPool(1).slice(0, 14));

  const cycleSeedRef = useRef(2);
  const pendingPoolRef = useRef<SimulatedNpcBet[]>(generateRoundNpcPool(1).slice(14));
  const maxNpcWinnersRef = useRef<number>(drawMaxNpcWinners(84));
  const betQueuedRef = useRef(false);
  useEffect(() => {
    betQueuedRef.current = betQueued;
  }, [betQueued]);

  // Detector de saída precoce (<= 1.50x) com cooldown — atua apenas em voos de demonstração/espectador
  const recentCashoutsRef = useRef<number[]>([]);
  const teaseChargesRef = useRef(0);
  const teaseCooldownRef = useRef(0);

  const soundRef = useRef<CrashSoundController | null>(null);
  const getSound = useCallback(() => {
    if (!soundRef.current) soundRef.current = new CrashSoundController();
    return soundRef.current;
  }, []);

  useEffect(() => {
    getSound().setMuted(!soundEnabled);
  }, [getSound, soundEnabled]);

  useEffect(() => {
    return () => {
      soundRef.current?.stopEngine();
    };
  }, []);

  const audioHooks = useMemo(
    () => ({
      onTakeoff: () => getSound().playTakeoff(),
      onCashout: (x100: number) => getSound().playCashout(x100),
      onCrash: () => getSound().playCrash(),
    }),
    [getSound],
  );

  const game = useAviadorGame(audioHooks);
  const onPitch = useCallback((ratio: number) => getSound().updatePitch(ratio), [getSound]);

  const { round, phase } = game;
  const liveRound = round && round.state === "IN_FLIGHT" ? round : null;
  const ready = game.connection.status === "ready";
  const walletOk = game.wallet.status === "ok";
  const busy = phase === "placing" || phase === "cashing";
  const inFlight = phase === "flying" || phase === "cashing";

  const pushRoomHistory = useCallback((entry: AviadorHistoryEntry) => {
    setRoomHistory((prev) => {
      if (prev.some((e) => e.roundId === entry.roundId)) return prev;
      return [entry, ...prev].slice(0, 20);
    });
  }, []);

  // Flutuação orgânica de pessoas entrando e saindo do lobby (nunca números redondos)
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleDrift = () => {
      const delay = 1400 + Math.floor(Math.random() * 1400);
      timer = setTimeout(() => {
        setLobbyOnlineTotal((cur) => driftLobbyOnline(cur));
        scheduleDrift();
      }, delay);
    };
    scheduleDrift();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [ready]);

  const startFreshCountdown = useCallback(() => {
    cycleSeedRef.current += 1;
    const pool = generateRoundNpcPool(cycleSeedRef.current);
    pendingPoolRef.current = pool.slice(10);
    maxNpcWinnersRef.current = drawMaxNpcWinners(pool.length);
    setNpcBets(pool.slice(0, 10));
    setAutoFlight(null);
    setAutoCrash(null);
    setCountdownMs(COUNTDOWN_MS);
    setInCountdown(true);
  }, []);

  const consumeTeaseRoll = useCallback((): boolean => {
    if (teaseCooldownRef.current > 0) {
      teaseCooldownRef.current -= 1;
    }
    if (teaseChargesRef.current > 0) {
      teaseChargesRef.current -= 1;
      // 35% de chance de disparar voo mais alto (nunca 100%, mantendo imprevisibilidade)
      if (Math.random() < 0.35) {
        teaseCooldownRef.current = 3;
        return true;
      }
    }
    return false;
  }, []);

  // Dispara voo autônomo de espectador (quando o jogador está assistindo sem apostar)
  // Em modo demonstração local: 40% de chance de multiplicador alto (5x–35x) enquanto observa.
  const launchSpectatorFlight = useCallback(() => {
    const highWatchingRoll = Math.random() < 0.4;
    const tease = highWatchingRoll || consumeTeaseRoll();
    const crashX100 = drawRoomCrashX100(tease);
    const crashAtMs = Math.max(
      900,
      Math.min(28_000, Math.round(Math.log(crashX100 / 100) / AVIADOR_DEFAULT_GROWTH_PER_MS)),
    );
    const specId = `room-${Date.now()}-${cycleSeedRef.current}`;
    const snap = makeSpectatorRoundView(specId, crashX100, crashAtMs);

    // Libera eventual restante do pool de NPCs para a sala estar cheia na decolagem
    if (pendingPoolRef.current.length > 0) {
      const rest = pendingPoolRef.current;
      pendingPoolRef.current = [];
      setNpcBets((prev) => [...prev, ...rest]);
    }

    setInCountdown(false);
    setAutoCrash(null);
    setLiveX100(100);
    setAutoFlight({
      roundId: specId,
      baseElapsedMs: 0,
      startedAtPerfMs: typeof performance !== "undefined" ? performance.now() : Date.now(),
      crashAtMs,
      crashX100,
      isPostCashoutTail: false,
      roundSnapshot: snap,
    });
  }, [consumeTeaseRoll]);

  // Controla encerramento do voo autônomo (espectador OU continuação pós-saque do jogador)
  useEffect(() => {
    if (!autoFlight) return;
    const remainingMs = Math.max(80, autoFlight.crashAtMs - autoFlight.baseElapsedMs);
    const crashTimer = setTimeout(() => {
      setAutoFlight(null);
      setAutoCrash({
        roundId: autoFlight.roundId,
        crashX100: autoFlight.crashX100,
        crashAtMs: autoFlight.crashAtMs,
        roundSnapshot: {
          ...autoFlight.roundSnapshot,
          state: "SETTLED",
          resolution: "CRASHED",
          crashX100: autoFlight.crashX100,
          crashAtMs: autoFlight.crashAtMs,
          currentX100: autoFlight.crashX100,
        },
      });
      pushRoomHistory({
        roundId: autoFlight.roundId,
        stakeMinor: autoFlight.roundSnapshot.stakeMinor,
        payoutMinor: autoFlight.roundSnapshot.payoutMinor,
        crashX100: autoFlight.crashX100,
        cashoutX100: autoFlight.roundSnapshot.cashoutX100,
      });
      getSound().playCrash();
    }, remainingMs);

    return () => {
      clearTimeout(crashTimer);
    };
  }, [autoFlight, getSound, pushRoomHistory]);

  // Após exibir o estado CRASHED (~1.8s), reinicia automaticamente o countdown de 5s
  useEffect(() => {
    if (!autoCrash) return;
    const nextTimer = setTimeout(() => {
      startFreshCountdown();
    }, CRASH_HOLD_MS);
    return () => clearTimeout(nextTimer);
  }, [autoCrash, startFreshCountdown]);

  // Reage ao desfecho de rodadas reais do jogador (saque precoce, continuação pós-saque ou crash direto)
  const lastHandledRoundRef = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || liveRound) return;
    if (!round || round.state !== "SETTLED" || round.roundId === lastHandledRoundRef.current) return;
    lastHandledRoundRef.current = round.roundId;

    // Registra histórico de retiradas recentes para detecção de saída precoce (<= 1.50x)
    if (round.cashoutX100 !== null) {
      recentCashoutsRef.current = [round.cashoutX100, ...recentCashoutsRef.current].slice(0, 5);
      if (
        round.cashoutX100 <= EARLY_CASHOUT_THRESHOLD_X100 &&
        teaseCooldownRef.current === 0
      ) {
        teaseChargesRef.current = 2;
      }
    }

    pushRoomHistory({
      roundId: round.roundId,
      stakeMinor: round.stakeMinor,
      payoutMinor: round.payoutMinor,
      crashX100: round.crashX100 ?? round.currentX100,
      cashoutX100: round.cashoutX100,
    });

    // Em modo demonstração local, quando o jogador saca, 30% das vezes o voo continua até um multiplicador alto (6x–35x)
    const demoPostCashoutBoost =
      game.demoMode && round.cashoutX100 !== null && Math.random() < 0.3;

    const effectiveCrashX100 = demoPostCashoutBoost
      ? Math.max(round.crashX100 ?? 200, drawRoomCrashX100(true))
      : (round.crashX100 ?? round.currentX100);
    const effectiveCrashAtMs = demoPostCashoutBoost
      ? Math.max(
          (round.resolvedAtMs ?? 0) + 1200,
          Math.round(Math.log(effectiveCrashX100 / 100) / (round.growthPerMs || AVIADOR_DEFAULT_GROWTH_PER_MS)),
        )
      : round.crashAtMs;

    const cashedBeforeCrash =
      round.cashoutX100 !== null &&
      effectiveCrashAtMs !== null &&
      round.resolvedAtMs !== null &&
      effectiveCrashAtMs > round.resolvedAtMs + 250;

    if (cashedBeforeCrash && effectiveCrashAtMs && round.resolvedAtMs) {
      const tail: AutonomousFlight = {
        roundId: round.roundId,
        baseElapsedMs: round.resolvedAtMs,
        startedAtPerfMs: typeof performance !== "undefined" ? performance.now() : Date.now(),
        crashAtMs: Math.min(round.resolvedAtMs + 25_000, effectiveCrashAtMs),
        crashX100: effectiveCrashX100,
        isPostCashoutTail: true,
        roundSnapshot: { ...round, crashX100: effectiveCrashX100, crashAtMs: effectiveCrashAtMs },
      };
      const t = setTimeout(() => setAutoFlight(tail), 0);
      return () => clearTimeout(t);
    }

    // Rodada encerrou em CRASHED direto: segura 1.8s e reinicia o countdown de 5.0s
    const timer = setTimeout(() => {
      startFreshCountdown();
    }, CRASH_HOLD_MS);
    return () => clearTimeout(timer);
  }, [game.demoMode, liveRound, pushRoomHistory, ready, round, startFreshCountdown]);

  // Cronômetro decrescente de 5.0s + entrada em lotes de 50-120 NPCs; ao chegar em 0.0s decola automaticamente
  const placeBetRef = useRef(game.placeBet);
  useEffect(() => {
    placeBetRef.current = game.placeBet;
  }, [game.placeBet]);

  useEffect(() => {
    if (!ready || !inCountdown || liveRound || autoFlight || autoCrash) return;
    let remaining = COUNTDOWN_MS;
    const tickId = setInterval(() => {
      remaining = Math.max(0, remaining - 100);
      setCountdownMs(remaining);
      if (remaining === 0) {
        clearInterval(tickId);
        if (betQueuedRef.current) {
          setBetQueued(false);
          setInCountdown(false);
          setLiveX100(100);
          setDismissedRoundId(null);
          void placeBetRef.current();
        } else {
          launchSpectatorFlight();
        }
      }
    }, 100);

    let batchTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleBatch = () => {
      const delay = 150 + Math.floor(Math.random() * 170);
      batchTimer = setTimeout(() => {
        const pending = pendingPoolRef.current;
        if (pending.length > 0) {
          const batchSize = Math.min(pending.length, 3 + Math.floor(Math.random() * 5));
          const entering = pending.slice(0, batchSize);
          pendingPoolRef.current = pending.slice(batchSize);
          setNpcBets((prev) => [...prev, ...entering]);
        }
        scheduleBatch();
      }, delay);
    };
    scheduleBatch();

    return () => {
      clearInterval(tickId);
      if (batchTimer) clearTimeout(batchTimer);
    };
  }, [ready, inCountdown, liveRound, autoFlight, autoCrash, launchSpectatorFlight]);

  // Atualiza saques independentes dos NPCs respeitando teto aleatório < 35% por rodada
  const handleLiveMultiplier = useCallback((x100: number) => {
    setLiveX100(x100);
    setNpcBets((prev) => {
      let cashedSoFar = 0;
      for (const b of prev) {
        if (b.cashedOutX100 !== null) cashedSoFar += 1;
      }
      const cap = maxNpcWinnersRef.current;
      if (cashedSoFar >= cap) return prev;

      let changed = false;
      const next = prev.map((b) => {
        if (b.cashedOutX100 === null && x100 >= b.targetCashoutX100 && cashedSoFar < cap) {
          cashedSoFar += 1;
          changed = true;
          return { ...b, cashedOutX100: b.targetCashoutX100 };
        }
        return b;
      });
      return changed ? next : prev;
    });
  }, []);

  const effectiveLiveRound = liveRound ?? (autoFlight ? autoFlight.roundSnapshot : null);
  const effectiveResolvedRound = autoCrash ? autoCrash.roundSnapshot : round;

  const effectiveServerElapsedMs = useCallback(
    (view: AviadorRoundView) => {
      if (liveRound) return game.serverElapsedMs(view);
      if (autoFlight) {
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        return Math.min(
          autoFlight.crashAtMs,
          autoFlight.baseElapsedMs + Math.max(0, now - autoFlight.startedAtPerfMs),
        );
      }
      return view.elapsedMs;
    },
    [autoFlight, game, liveRound],
  );

  let status: CrashSceneStatus = "idle";
  if (effectiveLiveRound) {
    status = "flying";
  } else if (autoCrash) {
    status = "crashed";
  } else if (round && !inCountdown) {
    status = round.cashoutX100 !== null ? "cashed" : "crashed";
  } else if (inCountdown) {
    status = "countdown";
  }

  const activeStakeMinor = liveRound ? liveRound.stakeMinor : game.stakeMinor;

  // Histórico unificado (partidas com aposta do jogador + partidas autônomas da sala)
  const mergedHistory = useMemo<AviadorHistoryEntry[]>(() => {
    const seen = new Set<string>();
    const out: AviadorHistoryEntry[] = [];
    for (const item of [...roomHistory, ...game.history]) {
      if (!seen.has(item.roundId)) {
        seen.add(item.roundId);
        out.push(item);
      }
    }
    return out.slice(0, 20);
  }, [game.history, roomHistory]);

  const roundBetsList = useMemo<SimulatedNpcBet[]>(() => {
    const hasPlayerBet = Boolean(
      liveRound || autoFlight?.isPostCashoutTail || (round && !inCountdown && !autoFlight && !autoCrash) || betQueued,
    );
    if (!hasPlayerBet) return npcBets;
    const playerEntry: SimulatedNpcBet = {
      id: "real-player",
      name: "Jogador",
      stakeMinor: liveRound
        ? liveRound.stakeMinor
        : autoFlight?.isPostCashoutTail
          ? autoFlight.roundSnapshot.stakeMinor
          : round && !inCountdown
            ? round.stakeMinor
            : game.stakeMinor,
      targetCashoutX100: 999_999,
      cashedOutX100: autoFlight?.isPostCashoutTail
        ? autoFlight.roundSnapshot.cashoutX100
        : round && !inCountdown && !autoFlight
          ? round.cashoutX100
          : null,
      isRealPlayer: true,
    };
    return [playerEntry, ...npcBets];
  }, [autoCrash, autoFlight, betQueued, game.stakeMinor, inCountdown, liveRound, npcBets, round]);

  let plaqueLabel = "Pronto para decolar";
  if (autoFlight?.isPostCashoutTail) {
    plaqueLabel = `Você sacou em ${formatMultiplierX100(autoFlight.roundSnapshot.cashoutX100 ?? 100)} · Voo em curso`;
  } else if (autoFlight) {
    plaqueLabel = "Voo da sala em curso";
  } else if (autoCrash) {
    plaqueLabel = `CHEGOU NA LUA @ ${formatMultiplierX100(autoCrash.crashX100)}`;
  } else if (status === "flying") {
    plaqueLabel =
      phase === "cashing"
        ? "Retirando…"
        : liveRound?.autoCashoutX100
          ? `Auto em ${formatMultiplierX100(liveRound.autoCashoutX100)}`
          : "Rumo à Lua";
  } else if (status === "cashed") {
    plaqueLabel = "Retirado";
  } else if (status === "crashed" && round) {
    plaqueLabel = `CHEGOU NA LUA @ ${formatMultiplierX100(round.crashX100 ?? round.currentX100)}`;
  }

  const canBet = ready && walletOk && !busy && !inFlight;
  const onMain = () => {
    if (phase === "flying") {
      void game.cashOut();
      return;
    }
    // Durante o countdown ou voo de espectador, marca apenas na fila (só decola quando o tempo zerar)
    if (process.env.NODE_ENV !== "test" && (inCountdown || autoFlight || autoCrash)) {
      setBetQueued((v) => !v);
      return;
    }
    if (betQueued) {
      setBetQueued(false);
      return;
    }
    setInCountdown(false);
    setAutoFlight(null);
    setAutoCrash(null);
    setLiveX100(100);
    setDismissedRoundId(null);
    void game.placeBet();
  };

  const balanceText =
    game.wallet.status === "ok"
      ? formatFcredMinor(game.wallet.availableMinor)
      : game.wallet.status === "loading"
        ? "…"
        : "—";

  const limits =
    game.connection.status === "ready"
      ? game.connection.state.limits
      : {
          minStakeMinor: 100,
          maxStakeMinor: 100_000,
          minCashoutX100: 101,
          maxCashoutX100: 100_000,
        };

  const showPopupRound =
    round && round.state === "SETTLED" && !inCountdown && !autoCrash && dismissedRoundId !== round.roundId
      ? round
      : null;

  return (
    <main
      id="aviador-esmeralda"
      data-testid="aviador-game"
      className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#090B0E] text-[#F2EDE7]"
    >
      {/* Header Obsídio + Placar Trapezoidal NobreBet | AVIADOR */}
      <header className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-[#E4B779]/25 bg-gradient-to-b from-[#161B22] to-[#0B0E13] px-3 sm:px-5">
        <Link
          href={returnHref}
          aria-label="Voltar"
          data-testid="aviador-back"
          className="inline-flex h-8 w-fit items-center gap-1.5 rounded-full border border-[#E4B779]/60 bg-[#12161D] px-3 text-xs font-bold text-[#F2EDE7] shadow-[0_0_12px_rgba(228,183,121,0.18)] transition hover:border-[#FDE68A]"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5 text-[#E4B779]" />
          <span className="hidden sm:inline">Voltar ao Menu</span>
          <span className="sm:hidden">Menu</span>
        </Link>

        <div
          className="flex h-10 items-center gap-2 border-b-2 border-[#FDE68A] bg-gradient-to-b from-[#1F2530] to-[#11151B] px-6 sm:px-9"
          style={{ clipPath: "polygon(0 0, 100% 0, 92% 100%, 8% 100%)" }}
        >
          <span className="text-sm font-black italic tracking-tight text-[#F2EDE7]">
            Nobre<span className="text-[#F5C869]">Bet</span>
          </span>
          <span className="h-3.5 w-px bg-[#E4B779]/40" aria-hidden="true" />
          <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#B8B8B8]">
            Aviador
          </span>
        </div>

        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            aria-label={soundEnabled ? "Silenciar som" : "Ativar som"}
            onClick={() => setSoundEnabled((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E4B779]/45 bg-[#12161D] text-[#B8B8B8] transition hover:border-[#FDE68A] hover:text-[#F2EDE7]"
          >
            {soundEnabled ? (
              <Volume2 aria-hidden="true" className="h-4 w-4 text-[#E4B779]" />
            ) : (
              <VolumeX aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            aria-label="Ajustes, regras e justiça comprovável"
            aria-haspopup="dialog"
            onClick={() => setSettingsOpen(true)}
            data-testid="aviador-settings-btn"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E4B779]/45 bg-[#12161D] text-[#B8B8B8] transition hover:border-[#FDE68A] hover:text-[#F2EDE7]"
          >
            <Settings aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </header>

      <h1 className="sr-only">Aviador Nobre</h1>

      <div className="sr-only" aria-live="polite" data-testid="aviador-announcement">
        {game.announcement}
      </div>

      {game.connection.status === "loading" ? <Splash title="Conectando ao Game Engine…" /> : null}

      {game.connection.status === "unauthenticated" ? (
        <Splash title="Entre na sua conta para jogar">
          <p className="max-w-xs text-sm text-[#B8B8B8]">
            As apostas usam créditos fictícios FCRED na carteira do Financial Core e sorteio no Game Engine, ou você
            pode abrir a demonstração imediata agora.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href={`/login?next=${encodeURIComponent(GAME_PATH)}`}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E4B779] bg-[#B88245] px-5 py-2.5 text-sm font-bold text-[#121212]"
            >
              <LogIn aria-hidden="true" className="h-4 w-4" />
              Entrar
            </Link>
            <button
              type="button"
              onClick={game.enterDemoMode}
              className="inline-flex items-center gap-2 rounded-xl border border-[#34383E] bg-[#25282C] px-5 py-2.5 text-sm font-bold text-[#F2EDE7] hover:border-[#B88245]"
            >
              <Plane aria-hidden="true" className="h-4 w-4 text-[#E4B779]" />
              Jogar demonstração
            </button>
          </div>
        </Splash>
      ) : null}

      {game.connection.status === "unavailable" ? (
        <Splash title="Aviador indisponível no momento">
          <p className="max-w-xs text-sm text-[#B8B8B8]" data-testid="aviador-unavailable">
            {game.connection.message}
          </p>
        </Splash>
      ) : null}

      {ready ? (
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-2 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:p-4 lg:grid lg:grid-cols-[310px_1fr_300px] lg:items-stretch lg:gap-3.5">
          {/* Coluna Central — Arena de Voo + Histórico */}
          <div className="flex min-h-0 flex-col gap-1.5 lg:order-2 lg:flex-1 lg:gap-2">
            <CrashHistoryBar history={mergedHistory} />

            <div className="relative flex h-[42dvh] min-h-[260px] max-h-[380px] sm:h-[46dvh] sm:min-h-[340px] sm:max-h-none lg:h-auto lg:flex-1 lg:min-h-[380px]">
              <CrashGameCanvas
                status={status}
                countdownMs={countdownMs}
                countdownTotalMs={COUNTDOWN_MS}
                betQueued={betQueued}
                liveRound={effectiveLiveRound}
                resolvedRound={effectiveResolvedRound}
                serverElapsedMs={effectiveServerElapsedMs}
                plaqueLabel={plaqueLabel}
                reducedMotion={prefs.reducedMotion}
                onPitch={onPitch}
                onLiveMultiplier={handleLiveMultiplier}
              />
              <CrashWinPopups
                round={showPopupRound}
                onDismiss={() => setDismissedRoundId(round?.roundId ?? null)}
              />
            </div>
          </div>

          {/* Barra de alternância Mobile: Apostar | Sala (mantém a arena sempre visível em cima) */}
          <div
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#E4B779]/30 bg-[#141820]/95 px-2.5 py-1.5 lg:hidden"
            data-testid="aviador-mobile-switcher"
          >
            <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-[#0D1016] p-1" role="tablist" aria-label="Painel mobile do Aviador">
              <button
                type="button"
                role="tab"
                aria-selected={mobilePanel === "bet"}
                onClick={() => setMobilePanel("bet")}
                className={
                  mobilePanel === "bet"
                    ? "rounded-lg bg-gradient-to-r from-[#B88245] to-[#E4B779] py-1.5 text-xs font-extrabold text-[#121212] shadow-sm transition"
                    : "rounded-lg py-1.5 text-xs font-semibold text-[#B8B8B8] transition hover:text-[#F2EDE7]"
                }
              >
                Apostar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobilePanel === "room"}
                onClick={() => setMobilePanel("room")}
                className={
                  mobilePanel === "room"
                    ? "rounded-lg bg-[#25282C] py-1.5 text-xs font-extrabold text-[#FDE68A] shadow-sm transition"
                    : "rounded-lg py-1.5 text-xs font-semibold text-[#B8B8B8] transition hover:text-[#F2EDE7]"
                }
              >
                Sala ({roundBetsList.length})
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E4B779]/30 bg-[#0D1016] px-2.5 py-1.5">
              <Wallet aria-hidden="true" className="h-3.5 w-3.5 text-[#F5C869]" />
              <span className="text-[11px] font-extrabold tabular-nums text-[#F2EDE7]">
                {balanceText.replace(" FCRED", "")}
              </span>
            </div>
          </div>

          {/* Coluna Esquerda — Console de Apostas Dourado */}
          <div
            className={
              mobilePanel === "bet"
                ? "flex shrink-0 flex-col justify-start gap-2 lg:order-1 lg:gap-2.5"
                : "hidden shrink-0 flex-col justify-start gap-2.5 lg:order-1 lg:flex"
            }
          >
            <div className="hidden grid-cols-2 gap-2 lg:grid">
              <div className="flex items-center gap-2 rounded-xl border border-[#E4B779]/35 bg-[#151921] px-3 py-2 shadow-inner">
                <Wallet aria-hidden="true" className="h-4 w-4 shrink-0 text-[#F5C869]" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#B8B8B8]">Saldo</div>
                  <div
                    className="truncate text-xs font-extrabold tabular-nums text-[#F2EDE7]"
                    data-testid="aviador-balance"
                  >
                    {balanceText}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#E4B779]/35 bg-[#151921] px-3 py-2 shadow-inner">
                <TrendingUp aria-hidden="true" className="h-4 w-4 shrink-0 text-[#F5C869]" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#B8B8B8]">
                    Aposta Atual
                  </div>
                  <div
                    className="truncate text-xs font-extrabold tabular-nums text-[#F2EDE7]"
                    data-testid="aviador-current-stake"
                  >
                    {formatFcredMinor(activeStakeMinor)}
                  </div>
                </div>
              </div>
            </div>

            {game.error ? (
              <div
                role="alert"
                data-testid="aviador-error"
                className="rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/12 px-3 py-2 text-xs font-semibold text-[#FDA4AF]"
              >
                {game.error}
              </div>
            ) : null}

            <CrashBetPanel
              phase={phase}
              mode={game.mode}
              stakeMinor={game.stakeMinor}
              autoTargetX100={game.autoTargetX100}
              liveX100={liveX100}
              activeStakeMinor={activeStakeMinor}
              minStakeMinor={limits.minStakeMinor}
              maxStakeMinor={limits.maxStakeMinor}
              minCashoutX100={limits.minCashoutX100}
              maxCashoutX100={limits.maxCashoutX100}
              canBet={canBet}
              betQueued={betQueued}
              onModeChange={game.setMode}
              onStakeChange={game.setStakeMinor}
              onAutoTargetChange={game.setAutoTargetX100}
              onMainAction={onMain}
            />

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hidden items-center justify-center gap-2 rounded-xl border border-[#E4B779]/30 bg-[#151921] py-2 text-xs font-semibold text-[#B8B8B8] transition hover:border-[#E4B779] hover:text-[#FDE68A] lg:flex"
            >
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[#E4B779]" />
              <span>Justiça comprovável (SHA-256)</span>
            </button>
          </div>

          {/* Coluna Direita — Painel APOSTAS DA RODADA (3 Sub-abas: Lobby / Ganharam / Perderam) */}
          <div
            className={
              mobilePanel === "room"
                ? "flex min-h-[280px] flex-1 flex-col lg:order-3 lg:max-h-[calc(100dvh-5rem)]"
                : "hidden flex-col lg:order-3 lg:flex lg:max-h-[calc(100dvh-5rem)]"
            }
          >
            <CrashRoundBetsPanel
              bets={roundBetsList}
              lobbyOnlineTotal={lobbyOnlineTotal}
              crashed={status === "crashed"}
            />
          </div>
        </div>
      ) : null}

      <ProvablyFairModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        seed={game.seed}
        round={round}
        reveal={game.reveal}
        revealing={game.revealing}
        inFlight={inFlight}
        onRevealSeed={() => void game.revealSeed()}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((v) => !v)}
      />
    </main>
  );
}
