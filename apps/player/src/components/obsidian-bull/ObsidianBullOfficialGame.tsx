"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Flame, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { WinCelebrationOverlay } from "@/components/vfx/WinCelebrationOverlay";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import {
  INITIAL_IDLE_343_GRID,
  isHighPrizeGoldOutcome,
  resolveObsidianSpinDurationMs,
  type Grid343Snapshot,
  type ObsidianBullColumns,
} from "@/lib/obsidian-bull/symbols";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";
import {
  BULL_STAKE_STEPS_MINOR,
  ObsidianBullControlConsole,
  type BullDrawerTab,
} from "./ObsidianBullControlConsole";
import {
  ObsidianBullDrawers,
  type AutoSpinConfig,
  type BullHistoryEntry,
} from "./ObsidianBullDrawers";
import type { BullGameVisualPhase } from "./ObsidianBullOfficialPixiCanvas";
import { ObsidianBullOfficialSvgFallback } from "./ObsidianBullOfficialSvgFallback";

const LazyPixiCanvas = dynamic(
  () => import("./ObsidianBullOfficialPixiCanvas").then((m) => m.ObsidianBullOfficialPixiCanvas),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#090f0c]" /> },
);

export function ObsidianBullOfficialGame() {
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [quickSpin, setQuickSpin] = useState(false);
  const [phase, setPhase] = useState<BullGameVisualPhase>("idle");
  const [grid, setGrid] = useState<Grid343Snapshot>(INITIAL_IDLE_343_GRID);
  const [won, setWon] = useState(false);
  const [highPrizeGold, setHighPrizeGold] = useState(false);
  const [progress, setProgress] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPayoutMinor, setLastPayoutMinor] = useState(0);
  const [history, setHistory] = useState<BullHistoryEntry[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<BullDrawerTab>(null);
  const [autoRemaining, setAutoRemaining] = useState(0);
  const [winVfx, setWinVfx] = useState<{ triggerKey: string | null; payoutMinor: number; multiplierRatio: number }>({
    triggerKey: null,
    payoutMinor: 0,
    multiplierRatio: 1,
  });

  const rafRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const finishSpinRef = useRef<(() => void) | null>(null);
  const autoRemainingRef = useRef(0);
  const autoConfigRef = useRef<AutoSpinConfig | null>(null);
  const autoStartBalanceRef = useRef(0);
  const spaceHeldRef = useRef(false);
  const spinFnRef = useRef<(() => Promise<void>) | null>(null);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const phaseRef = useRef(phase);
  const busyRef = useRef(busy);
  const stakeRef = useRef(stakeMinor);
  const balanceRef = useRef(bankroll.balanceMinor);
  const drawerRef = useRef(activeDrawer);

  useEffect(() => {
    phaseRef.current = phase;
    busyRef.current = busy;
    stakeRef.current = stakeMinor;
    balanceRef.current = bankroll.balanceMinor;
    drawerRef.current = activeDrawer;
    stopAudioRef.current = () => prefs.getAudio()?.stopContinuous();
  }, [activeDrawer, bankroll.balanceMinor, busy, phase, prefs, stakeMinor]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
      stopAudioRef.current?.();
    };
  }, []);

  const stopAutoSpin = useCallback(() => {
    autoRemainingRef.current = 0;
    autoConfigRef.current = null;
    setAutoRemaining(0);
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  const handleQuickStop = useCallback(() => {
    if (phaseRef.current !== "spinning" || !finishSpinRef.current) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(1);
    const done = finishSpinRef.current;
    finishSpinRef.current = null;
    done();
  }, []);

  const executeSpin = useCallback(async () => {
    if (phaseRef.current === "spinning" || busyRef.current) return;
    const currentStake = stakeRef.current;
    const currentBalance = balanceRef.current;
    if (currentBalance < currentStake) {
      setErrorMsg("Saldo FCRED insuficiente. Toque na carteira para recarregar.");
      stopAutoSpin();
      return;
    }

    prefs.getAudio()?.playUiClick("bet");
    setErrorMsg(null);
    setMenuOpen(false);
    setBusy(true);
    bankroll.debit(currentStake);
    const balanceAfterDebit = Math.max(0, currentBalance - currentStake);

    try {
      const res = await fetch("/api/play/arcade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "obsidian_bull_spin", stakeMinor: currentStake }),
      });
      const data = (await res.json()) as {
        roundId?: string;
        columns?: ObsidianBullColumns;
        winningLines?: number[];
        highlightedKeys?: string[];
        goldenForgeTriggered?: boolean;
        fullBoardBonus?: boolean;
        multiplierX100?: number;
        payoutMinor?: number;
        won?: boolean;
        error?: string;
      };

      if (!res.ok || !data.roundId || !data.columns) {
        bankroll.credit(currentStake);
        setErrorMsg(data.error ?? "Não foi possível girar o Touro Obsidiana.");
        stopAutoSpin();
        return;
      }

      const roundId = data.roundId;
      const nextGrid: Grid343Snapshot = {
        columns: data.columns,
        winningLines: data.winningLines ?? [],
        highlightedKeys: new Set(data.highlightedKeys ?? []),
      };
      const isWon = Boolean(data.won && (data.payoutMinor ?? 0) > 0);
      const payout = data.payoutMinor ?? 0;
      const multX100 = data.multiplierX100 ?? 0;
      const multRatio = multX100 / 100;
      const forge = Boolean(data.goldenForgeTriggered);
      const isGoldEvent = isHighPrizeGoldOutcome(isWon, multX100, forge);
      const nowLabel = new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      setGrid(nextGrid);
      setWon(isWon);
      setHighPrizeGold(isGoldEvent);

      const finishSpin = () => {
        finishSpinRef.current = null;
        if (isWon) {
          bankroll.credit(payout);
          prefs.getAudio()?.playWinFanfare(Math.max(1, multRatio), "slots");
          setWinVfx({ triggerKey: roundId, payoutMinor: payout, multiplierRatio: Math.max(1, multRatio) });
        } else {
          prefs.getAudio()?.onRoundReveal("slots_3x1", false, 0);
        }
        const finalBalance = balanceAfterDebit + (isWon ? payout : 0);
        setPhase(isWon ? "won" : "lost");
        setLastPayoutMinor(payout);
        setProgress(1);
        setHistory((prev) => [
          {
            id: roundId,
            timestampLabel: nowLabel,
            stakeMinor: currentStake,
            payoutMinor: payout,
            multiplierX100: multX100,
            winningLinesCount: nextGrid.winningLines.length,
            goldenForge: forge,
            won: isWon,
          },
          ...prev.slice(0, 29),
        ]);

        // Auto Spin ou tecla Espaço mantida pressionada
        if (autoRemainingRef.current > 0) {
          const nextRem = autoRemainingRef.current - 1;
          const cfg = autoConfigRef.current;
          const stopLoss =
            cfg && cfg.stopOnDecreaseMinor > 0 && autoStartBalanceRef.current - finalBalance >= cfg.stopOnDecreaseMinor;
          const stopGain =
            cfg && cfg.stopOnIncreaseMinor > 0 && finalBalance - autoStartBalanceRef.current >= cfg.stopOnIncreaseMinor;
          const stopSingle = cfg && cfg.stopOnSingleWinMinor > 0 && payout >= cfg.stopOnSingleWinMinor;

          if (nextRem <= 0 || stopLoss || stopGain || stopSingle || finalBalance < stakeRef.current) {
            stopAutoSpin();
          } else {
            autoRemainingRef.current = nextRem;
            setAutoRemaining(nextRem);
            const delayMs = isWon ? (isGoldEvent ? 1850 : 1250) : quickSpin ? 320 : 620;
            autoTimerRef.current = window.setTimeout(() => {
              void spinFnRef.current?.();
            }, delayMs);
          }
        } else if (spaceHeldRef.current && finalBalance >= stakeRef.current && !drawerRef.current) {
          const holdDelay = isWon ? 1100 : 340;
          autoTimerRef.current = window.setTimeout(() => {
            if (spaceHeldRef.current) void spinFnRef.current?.();
          }, holdDelay);
        }
      };

      finishSpinRef.current = finishSpin;

      if (prefs.reducedMotion) {
        setProgress(1);
        finishSpin();
        return;
      }

      const durationMs = resolveObsidianSpinDurationMs(isGoldEvent, quickSpin);
      prefs.getAudio()?.onRoundStart("slots_3x1");
      if (isGoldEvent) {
        prefs.getAudio()?.startGoldenForgeMusic(durationMs);
      }
      setPhase("spinning");
      setProgress(0);

      const startTs = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - startTs) / durationMs);
        setProgress(p);
        prefs.getAudio()?.onRoundProgress("slots_3x1", p);
        if (p < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          finishSpin();
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      bankroll.credit(currentStake);
      setErrorMsg("Falha de conexão com o servidor.");
      stopAutoSpin();
    } finally {
      setBusy(false);
    }
  }, [bankroll, prefs, quickSpin, stopAutoSpin]);

  useEffect(() => {
    spinFnRef.current = executeSpin;
  }, [executeSpin]);

  // Suporte à tecla <Space> (inicia giro, parada rápida no toque e contínuo ao segurar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || drawerRef.current) return;
      const t = e.target;
      if (
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        t instanceof HTMLAnchorElement ||
        (t instanceof HTMLButtonElement && t.dataset.testid !== "obsidian-bull-spin-btn")
      ) {
        return;
      }
      e.preventDefault();
      spaceHeldRef.current = true;
      if (!e.repeat) {
        if (phaseRef.current === "spinning") {
          handleQuickStop();
        } else {
          void spinFnRef.current?.();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeldRef.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handleQuickStop]);

  const stepBet = (dir: -1 | 1) => {
    if (phase === "spinning" || busy || autoRemaining > 0) return;
    prefs.getAudio()?.playUiClick("chip");
    const idx = BULL_STAKE_STEPS_MINOR.findIndex((v) => v >= stakeMinor);
    const cur = idx === -1 ? BULL_STAKE_STEPS_MINOR.length - 1 : idx;
    const nextIdx = Math.max(0, Math.min(BULL_STAKE_STEPS_MINOR.length - 1, cur + dir));
    setStakeMinor(BULL_STAKE_STEPS_MINOR[nextIdx]!);
  };

  const handlePrimarySpinClick = () => {
    if (autoRemaining > 0) {
      stopAutoSpin();
      return;
    }
    if (phase === "spinning") {
      handleQuickStop();
      return;
    }
    void executeSpin();
  };

  const handleStartAuto = (cfg: AutoSpinConfig) => {
    autoStartBalanceRef.current = bankroll.balanceMinor;
    autoConfigRef.current = cfg;
    autoRemainingRef.current = cfg.count;
    setAutoRemaining(cfg.count);
    setMenuOpen(false);
    void executeSpin();
  };

  const stageMarquee =
    phase === "spinning"
      ? highPrizeGold
        ? "FORJA DOURADA · TRANSFORMANDO..."
        : "ROLOS 3-4-3 EM MOVIMENTO"
      : phase === "won"
        ? highPrizeGold
          ? `PRÊMIO ALTO · +${formatFcredMinor(lastPayoutMinor)}`
          : `VITÓRIA · +${formatFcredMinor(lastPayoutMinor)}`
        : "TOURO OBSIDIANA · 10 LINHAS";

  const accessibleText =
    phase === "won"
      ? `Vitória +${formatFcredMinor(lastPayoutMinor)}`
      : phase === "spinning"
        ? "Cilindros 3-4-3 girando"
        : "Touro Obsidiana pronto para girar";

  return (
    <>
      <div
        id="portfolio-game-surface"
        data-testid="portfolio-game-shell"
        className="cz-mobile-surface cz-min-h-dvh flex flex-col bg-[#060e0a] text-[#f8fafc]"
      >
        <header className="cz-pt-safe-compact sticky top-0 z-20 border-b border-[#1c3829] bg-[#091610]/95 backdrop-blur">
          <div className="mx-auto flex h-12 max-w-[560px] items-center justify-between gap-2 px-3">
            <Link
              href="/catalog"
              data-testid="portfolio-back-link"
              aria-label="Voltar para Catálogo"
              className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-xl border border-[#244835] bg-[#0f2419] px-2.5 text-xs font-bold text-[#f8fafc] hover:border-[#fde047]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Catálogo</span>
            </Link>
            <h1 className="truncate text-sm font-extrabold tracking-tight text-[#fde68a] sm:text-base">
              Touro Obsidiana 3-4-3
            </h1>
            <button
              type="button"
              data-testid="portfolio-sound-btn"
              aria-pressed={prefs.soundEnabled}
              aria-label={prefs.soundEnabled ? "Silenciar áudio" : "Ativar áudio"}
              onClick={prefs.toggleSound}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#244835] bg-[#0f2419] text-[#f8fafc] hover:border-[#fde047]"
            >
              {prefs.soundEnabled ? (
                <Volume2 aria-hidden="true" className="h-4 w-4 text-[#4ade80]" />
              ) : (
                <VolumeX aria-hidden="true" className="h-4 w-4 text-[#cbd5e1]" />
              )}
            </button>
          </div>
        </header>

        <main
          id="main-content"
          className="relative mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center px-2 py-2"
        >
          {errorMsg && (
            <p
              role="alert"
              className="mb-2 w-full rounded-xl border border-[#fbbf24]/60 bg-[#3b290a] px-3 py-1.5 text-center text-xs font-bold text-[#fef08a]"
            >
              {errorMsg}
            </p>
          )}

          <div
            data-testid="obsidian-official-stage-wrap"
            onClick={() => {
              if (phase === "spinning") handleQuickStop();
            }}
            className="relative mx-auto w-full cursor-pointer select-none"
            style={{ maxWidth: "min(388px, max(240px, calc((100dvh - 188px) * 0.4615)))" }}
          >
            <div className="relative aspect-[432/936] w-full overflow-hidden rounded-2xl border border-[#d4a448]/65 bg-[#050a07] shadow-2xl">
              {prefs.fallbackActive ? (
                <ObsidianBullOfficialSvgFallback
                  grid={grid}
                  won={won}
                  phase={phase}
                  highPrizeGold={highPrizeGold}
                  reducedMotion={prefs.reducedMotion}
                  accessibleText={accessibleText}
                />
              ) : (
                <LazyPixiCanvas
                  grid={grid}
                  won={won}
                  phase={phase}
                  highPrizeGold={highPrizeGold}
                  progress={progress}
                  reducedMotion={prefs.reducedMotion}
                  accessibleText={accessibleText}
                  onFallbackRequired={prefs.toggleFallback}
                />
              )}

              <div className="pointer-events-none absolute inset-x-[9.5%] top-[54.9%] z-10 flex h-[4.3%] items-center justify-center px-2">
                <span className="truncate text-[10px] font-black tracking-[0.06em] text-[#fde68a] uppercase sm:text-[11px]">
                  {stageMarquee}
                </span>
              </div>

              {highPrizeGold && (phase === "spinning" || phase === "won") && (
                <div className="pointer-events-none absolute top-2.5 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[#fde047]/80 bg-black/80 px-3 py-1 text-[11px] font-black tracking-wide text-[#fde047] shadow-lg">
                  <span className="inline-flex items-center gap-1">
                    <Flame aria-hidden="true" className="h-3.5 w-3.5 text-[#f59e0b]" />
                    FORJA DOURADA
                  </span>
                </div>
              )}

              <WinCelebrationOverlay
                triggerKey={winVfx.triggerKey}
                payoutMinor={winVfx.payoutMinor}
                multiplierRatio={winVfx.multiplierRatio}
                reducedMotion={prefs.reducedMotion}
              />
            </div>
          </div>
        </main>

        <ObsidianBullControlConsole
          balanceMinor={bankroll.balanceMinor}
          stakeMinor={stakeMinor}
          lastPayoutMinor={lastPayoutMinor}
          spinning={phase === "spinning"}
          busy={busy}
          quickSpin={quickSpin}
          soundEnabled={prefs.soundEnabled}
          autoRemaining={autoRemaining}
          menuOpen={menuOpen}
          onToggleMenu={() => setMenuOpen((o) => !o)}
          onToggleTurbo={() => {
            prefs.getAudio()?.playUiClick("select");
            setQuickSpin((q) => !q);
          }}
          onToggleSound={prefs.toggleSound}
          onDecreaseBet={() => stepBet(-1)}
          onIncreaseBet={() => stepBet(1)}
          onPrimarySpinClick={handlePrimarySpinClick}
          onOpenDrawer={(tab) => {
            setMenuOpen(false);
            setActiveDrawer(tab);
          }}
        />
      </div>

      <ObsidianBullDrawers
        activeTab={activeDrawer}
        balanceMinor={bankroll.balanceMinor}
        stakeMinor={stakeMinor}
        history={history}
        reducedMotion={prefs.reducedMotion}
        fallbackActive={prefs.fallbackActive}
        onClose={() => setActiveDrawer(null)}
        onRefill={() => {
          prefs.getAudio()?.playUiClick("chip");
          bankroll.refill();
        }}
        onSelectStake={(next) => {
          prefs.getAudio()?.playUiClick("chip");
          setStakeMinor(next);
        }}
        onStartAuto={handleStartAuto}
        onToggleReducedMotion={prefs.toggleReducedMotion}
        onToggleFallback={prefs.toggleFallback}
      />
    </>
  );
}
