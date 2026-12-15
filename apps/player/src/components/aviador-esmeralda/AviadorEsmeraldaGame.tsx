"use client";

import { ArrowLeft, LogIn, Plane, Settings, ShieldCheck, TrendingUp, Volume2, VolumeX, Wallet } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CrashBetPanel } from "@/components/crash/CrashBetPanel";
import { CrashGameCanvas, type CrashSceneStatus } from "@/components/crash/CrashGameCanvas";
import { CrashHistoryBar } from "@/components/crash/CrashHistoryBar";
import { CrashRoundBetsPanel } from "@/components/crash/CrashRoundBetsPanel";
import {
  generateRoundNpcPool,
  type SimulatedNpcBet,
} from "@/components/crash/npc-generator";
import { CrashSoundController } from "@/components/crash/CrashSoundController";
import { CrashWinPopups } from "@/components/crash/CrashWinPopups";
import { ProvablyFairModal } from "@/components/crash/ProvablyFairModal";
import type { AviadorRoundView } from "@/lib/aviador/contracts";
import { formatMultiplierX100 } from "@/lib/aviador/flight-math";
import { useAviadorGame } from "@/lib/aviador/use-aviador-game";
import { formatFcredMinor } from "@/lib/format/fcred";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";

const GAME_PATH = "/jogos/aviador-esmeralda";
const COUNTDOWN_MS = 5_000;
const CRASH_HOLD_MS = 1_500;

interface SpectatorTail {
  roundId: string;
  baseElapsedMs: number;
  startedAtPerfMs: number;
  crashAtMs: number;
  crashX100: number;
  roundSnapshot: AviadorRoundView;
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
  const [dismissedRoundId, setDismissedRoundId] = useState<string | null>(null);
  const [liveX100, setLiveX100] = useState(100);

  // Ciclo de 5s + pool de 50-120 NPCs entrando em lotes
  const [inCountdown, setInCountdown] = useState(true);
  const [countdownMs, setCountdownMs] = useState(COUNTDOWN_MS);
  const [betQueued, setBetQueued] = useState(false);
  const [spectatorTail, setSpectatorTail] = useState<SpectatorTail | null>(null);
  const [npcBets, setNpcBets] = useState<SimulatedNpcBet[]>(() => generateRoundNpcPool(1).slice(0, 14));

  const cycleSeedRef = useRef(2);
  const pendingPoolRef = useRef<SimulatedNpcBet[]>(generateRoundNpcPool(1).slice(14));
  const betQueuedRef = useRef(false);
  useEffect(() => {
    betQueuedRef.current = betQueued;
  }, [betQueued]);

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

  const startFreshCountdown = useCallback(() => {
    cycleSeedRef.current += 1;
    const pool = generateRoundNpcPool(cycleSeedRef.current);
    pendingPoolRef.current = pool.slice(10);
    setNpcBets(pool.slice(0, 10));
    setSpectatorTail(null);
    setCountdownMs(COUNTDOWN_MS);
    setInCountdown(true);
  }, []);

  // Quando o jogador saca (cashoutX100 !== null) mas o crash real ainda vai acontecer,
  // mantém o voo ativo em modo espectador até o crashAtMs real antes de encerrar e abrir o countdown de 5s.
  const lastHandledRoundRef = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || liveRound) return;
    if (!round || round.state !== "SETTLED" || round.roundId === lastHandledRoundRef.current) return;
    lastHandledRoundRef.current = round.roundId;

    const cashedBeforeCrash =
      round.cashoutX100 !== null &&
      round.crashAtMs !== null &&
      round.resolvedAtMs !== null &&
      round.crashAtMs > round.resolvedAtMs + 250;

    if (cashedBeforeCrash && round.crashAtMs && round.resolvedAtMs && round.crashX100) {
      const remainingMs = Math.min(25_000, round.crashAtMs - round.resolvedAtMs);
      const tail: SpectatorTail = {
        roundId: round.roundId,
        baseElapsedMs: round.resolvedAtMs,
        startedAtPerfMs: typeof performance !== "undefined" ? performance.now() : Date.now(),
        crashAtMs: round.crashAtMs,
        crashX100: round.crashX100,
        roundSnapshot: round,
      };
      const startTimer = setTimeout(() => setSpectatorTail(tail), 0);
      const crashTimer = setTimeout(() => {
        setSpectatorTail(null);
        getSound().playCrash();
      }, remainingMs);
      const nextCountdownTimer = setTimeout(() => {
        startFreshCountdown();
      }, remainingMs + CRASH_HOLD_MS);

      return () => {
        clearTimeout(startTimer);
        clearTimeout(crashTimer);
        clearTimeout(nextCountdownTimer);
      };
    }

    // Rodada encerrou em CRASHED direto: segura 1.5s e inicia próximo countdown de 5.0s
    const timer = setTimeout(() => {
      startFreshCountdown();
    }, CRASH_HOLD_MS);
    return () => clearTimeout(timer);
  }, [getSound, liveRound, ready, round, startFreshCountdown]);

  // Cronômetro decrescente de 5.0s + lotes progressivos de 50-120 NPCs (a cada 150ms–320ms)
  const placeBetRef = useRef(game.placeBet);
  useEffect(() => {
    placeBetRef.current = game.placeBet;
  }, [game.placeBet]);

  useEffect(() => {
    if (!ready || !inCountdown || liveRound || spectatorTail) return;
    let remaining = COUNTDOWN_MS;
    const tickId = setInterval(() => {
      remaining = Math.max(0, remaining - 100);
      setCountdownMs(remaining);
      if (remaining === 0) {
        if (betQueuedRef.current) {
          setBetQueued(false);
          setInCountdown(false);
          setLiveX100(100);
          setDismissedRoundId(null);
          void placeBetRef.current();
        } else {
          remaining = COUNTDOWN_MS;
          cycleSeedRef.current += 1;
          const pool = generateRoundNpcPool(cycleSeedRef.current);
          pendingPoolRef.current = pool.slice(10);
          setNpcBets(pool.slice(0, 10));
          setCountdownMs(COUNTDOWN_MS);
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
  }, [ready, inCountdown, liveRound, spectatorTail]);

  // Atualiza saques independentes dos NPCs sempre que o multiplicador cruzar o targetCashoutX100
  const handleLiveMultiplier = useCallback((x100: number) => {
    setLiveX100(x100);
    setNpcBets((prev) => {
      let changed = false;
      const next = prev.map((b) => {
        if (b.cashedOutX100 === null && x100 >= b.targetCashoutX100) {
          changed = true;
          return { ...b, cashedOutX100: b.targetCashoutX100 };
        }
        return b;
      });
      return changed ? next : prev;
    });
  }, []);

  // Relógio unificado: voo ativo do jogador OU continuação pós-saque até o crash real
  const effectiveLiveRound = liveRound ?? (spectatorTail ? spectatorTail.roundSnapshot : null);
  const effectiveServerElapsedMs = useCallback(
    (view: AviadorRoundView) => {
      if (liveRound) return game.serverElapsedMs(view);
      if (spectatorTail) {
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        return Math.min(
          spectatorTail.crashAtMs,
          spectatorTail.baseElapsedMs + Math.max(0, now - spectatorTail.startedAtPerfMs),
        );
      }
      return view.elapsedMs;
    },
    [game, liveRound, spectatorTail],
  );

  let status: CrashSceneStatus = "idle";
  if (effectiveLiveRound) {
    status = "flying";
  } else if (round && !inCountdown) {
    status = round.cashoutX100 !== null ? "cashed" : "crashed";
  } else if (inCountdown) {
    status = "countdown";
  }

  const activeStakeMinor = liveRound ? liveRound.stakeMinor : game.stakeMinor;

  // Lista completa (50–120 jogadores): jogador real sempre destacado com badge "Você"
  const roundBetsList = useMemo<SimulatedNpcBet[]>(() => {
    const hasPlayerBet = Boolean(liveRound || spectatorTail || (round && !inCountdown) || betQueued);
    if (!hasPlayerBet) return npcBets;
    const playerEntry: SimulatedNpcBet = {
      id: "real-player",
      name: "Jogador",
      stakeMinor: liveRound
        ? liveRound.stakeMinor
        : spectatorTail
          ? spectatorTail.roundSnapshot.stakeMinor
          : round && !inCountdown
            ? round.stakeMinor
            : game.stakeMinor,
      targetCashoutX100: 999_999,
      cashedOutX100: spectatorTail
        ? spectatorTail.roundSnapshot.cashoutX100
        : round && !inCountdown
          ? round.cashoutX100
          : null,
      isRealPlayer: true,
    };
    return [playerEntry, ...npcBets];
  }, [betQueued, game.stakeMinor, inCountdown, liveRound, npcBets, round, spectatorTail]);

  let plaqueLabel = "Pronto para decolar";
  if (spectatorTail) {
    plaqueLabel = `Você sacou em ${formatMultiplierX100(spectatorTail.roundSnapshot.cashoutX100 ?? 100)} · Voo em curso`;
  } else if (status === "flying") {
    plaqueLabel =
      phase === "cashing"
        ? "Retirando…"
        : liveRound?.autoCashoutX100
          ? `Auto em ${formatMultiplierX100(liveRound.autoCashoutX100)}`
          : "Em voo";
  } else if (status === "cashed") {
    plaqueLabel = "Retirado";
  } else if (status === "crashed") {
    plaqueLabel = "Fim do voo";
  }

  const canBet = ready && walletOk && !busy && !inFlight && !spectatorTail;
  const onMain = () => {
    if (phase === "flying") {
      void game.cashOut();
      return;
    }
    if (betQueued) {
      setBetQueued(false);
      return;
    }
    setInCountdown(false);
    setSpectatorTail(null);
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
    round && round.state === "SETTLED" && !inCountdown && dismissedRoundId !== round.roundId ? round : null;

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
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-2.5 p-2.5 sm:p-4 lg:grid lg:grid-cols-[310px_1fr_300px] lg:items-stretch lg:gap-3.5">
          {/* Coluna Central — Arena de Voo + Histórico */}
          <div className="flex min-h-0 flex-1 flex-col gap-2 lg:order-2">
            <CrashHistoryBar history={game.history} />

            <div className="relative flex flex-1 min-h-[280px] sm:min-h-[380px]">
              <CrashGameCanvas
                status={status}
                countdownMs={countdownMs}
                countdownTotalMs={COUNTDOWN_MS}
                liveRound={effectiveLiveRound}
                resolvedRound={round}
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

          {/* Coluna Esquerda — Console de Apostas Dourado */}
          <div className="flex shrink-0 flex-col justify-start gap-2.5 lg:order-1">
            <div className="grid grid-cols-2 gap-2">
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

          {/* Coluna Direita — Painel APOSTAS DA RODADA (50-120 NPCs + Jogador Real) */}
          <div className="flex max-h-[340px] flex-col lg:order-3 lg:max-h-[calc(100dvh-5rem)]">
            <CrashRoundBetsPanel bets={roundBetsList} crashed={status === "crashed"} />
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
