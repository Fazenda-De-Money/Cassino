"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Flame, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { WinCelebrationOverlay } from "@/components/vfx/WinCelebrationOverlay";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import {
  FORTUNE_343_THEMES,
  type Fortune343Columns,
  type Fortune343GridSnapshot,
  type Fortune343ThemeId,
} from "@/lib/obsidian-bull/fortune-343-themes";
import {
  isHighPrizeGoldOutcome,
  resolveObsidianSpinDurationMs,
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

export interface ObsidianBullOfficialGameProps {
  readonly themeId?: Fortune343ThemeId;
}

export function ObsidianBullOfficialGame({ themeId = "obsidian-bull" }: ObsidianBullOfficialGameProps = {}) {
  const theme = FORTUNE_343_THEMES[themeId];
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [quickSpin, setQuickSpin] = useState(false);
  const [phase, setPhase] = useState<BullGameVisualPhase>("idle");
  const [grid, setGrid] = useState<Fortune343GridSnapshot>(theme.initialGrid);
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

  const { soundEnabled, getAudio } = prefs;

  useEffect(() => {
    phaseRef.current = phase;
    busyRef.current = busy;
    stakeRef.current = stakeMinor;
    balanceRef.current = bankroll.balanceMinor;
    drawerRef.current = activeDrawer;
    stopAudioRef.current = () => {
      const audio = getAudio();
      audio?.stopContinuous();
      audio?.stopBackgroundMusic();
    };
  }, [activeDrawer, bankroll.balanceMinor, busy, getAudio, phase, stakeMinor]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
      stopAudioRef.current?.();
    };
  }, []);

  // Trilha sonora festiva contínua: inicia no primeiro gesto e respeita mudo / visibilidade da aba
  useEffect(() => {
    const audio = getAudio();
    if (!audio || !soundEnabled) {
      audio?.stopBackgroundMusic();
      return;
    }

    const startBgm = () => {
      if (!document.hidden) {
        audio.startBackgroundMusic(theme.bgmTheme);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        audio.stopBackgroundMusic();
      } else {
        audio.startBackgroundMusic(theme.bgmTheme);
      }
    };

    window.addEventListener("pointerdown", startBgm, { passive: true });
    window.addEventListener("keydown", startBgm, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.removeEventListener("pointerdown", startBgm);
      window.removeEventListener("keydown", startBgm);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [getAudio, soundEnabled, theme.bgmTheme]);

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
        body: JSON.stringify({ action: theme.apiAction, stakeMinor: currentStake }),
      });
      const data = (await res.json()) as {
        roundId?: string;
        columns?: Fortune343Columns;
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
        setErrorMsg(data.error ?? theme.copy.spinErrorText);
        stopAutoSpin();
        return;
      }

      const roundId = data.roundId;
      const nextGrid: Fortune343GridSnapshot = {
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
          prefs.getAudio()?.playWinFanfare(Math.max(1, multRatio), "slots", theme.bgmTheme);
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
        prefs.getAudio()?.startGoldenForgeMusic(durationMs, theme.bgmTheme);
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
  }, [bankroll, prefs, quickSpin, stopAutoSpin, theme]);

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
        ? theme.copy.marqueeHighSpin
        : theme.copy.marqueeNormalSpin
      : phase === "won"
        ? highPrizeGold
          ? `PRÊMIO ALTO · +${formatFcredMinor(lastPayoutMinor)}`
          : `VITÓRIA · +${formatFcredMinor(lastPayoutMinor)}`
        : theme.copy.marqueeIdle;

  const accessibleText =
    phase === "won"
      ? `Vitória +${formatFcredMinor(lastPayoutMinor)}`
      : phase === "spinning"
        ? "Cilindros 3-4-3 girando"
        : theme.copy.readyAriaText;

  return (
    <div
      id="portfolio-game-surface"
      data-testid="portfolio-game-shell"
      className="cz-mobile-surface flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#040a07] text-[#f8fafc]"
    >
      <main
        id="main-content"
        className="relative flex h-full w-full items-center justify-center overflow-hidden p-0"
      >
        <h1 className="sr-only">{theme.title}</h1>

        <div
          data-testid="obsidian-official-stage-wrap"
          onClick={() => {
            if (phase === "spinning") handleQuickStop();
          }}
          className="relative mx-auto flex h-full w-full cursor-pointer select-none items-center justify-center"
          style={{ maxWidth: "min(100vw, 480px, calc(100dvh * 0.4615))" }}
        >
          <div className="relative aspect-[432/936] max-h-[100dvh] w-full overflow-hidden bg-[#050a07] shadow-2xl sm:rounded-2xl sm:border sm:border-[#d4a448]/65">
            {prefs.fallbackActive ? (
              <ObsidianBullOfficialSvgFallback
                themeId={themeId}
                grid={grid}
                won={won}
                phase={phase}
                highPrizeGold={highPrizeGold}
                reducedMotion={prefs.reducedMotion}
                accessibleText={accessibleText}
              />
            ) : (
              <LazyPixiCanvas
                themeId={themeId}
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

            {/* Botões flutuantes de navegação e som sobrepostos dentro do palco */}
            <Link
              href="/catalog"
              data-testid="portfolio-back-link"
              aria-label="Voltar para Catálogo"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-2.5 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#d4a448]/65 bg-[#07150e]/80 text-[#fde68a] shadow-lg backdrop-blur-sm transition-colors hover:border-[#fde047] hover:bg-[#0d261a]/95"
            >
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
            </Link>

            <button
              type="button"
              data-testid="portfolio-sound-btn"
              aria-pressed={prefs.soundEnabled}
              aria-label={prefs.soundEnabled ? "Silenciar áudio" : "Ativar áudio"}
              onClick={(e) => {
                e.stopPropagation();
                prefs.toggleSound();
              }}
              className="absolute top-2.5 right-2.5 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#d4a448]/65 bg-[#07150e]/80 text-[#f8fafc] shadow-lg backdrop-blur-sm transition-colors hover:border-[#fde047] hover:bg-[#0d261a]/95"
            >
              {prefs.soundEnabled ? (
                <Volume2 aria-hidden="true" className="h-5 w-5 text-[#4ade80]" />
              ) : (
                <VolumeX aria-hidden="true" className="h-5 w-5 text-[#cbd5e1]" />
              )}
            </button>

            {errorMsg && (
              <p
                role="alert"
                className="absolute inset-x-3 top-14 z-40 rounded-xl border border-[#fbbf24]/70 bg-[#3b290a]/95 px-3 py-1.5 text-center text-xs font-bold text-[#fef08a] shadow-lg"
              >
                {errorMsg}
              </p>
            )}

            <div className="pointer-events-none absolute inset-x-[9.5%] top-[54.9%] z-10 flex h-[4.3%] items-center justify-center px-2">
              <span className="truncate text-[10px] font-black tracking-[0.06em] text-[#fde68a] uppercase sm:text-[11px]">
                {stageMarquee}
              </span>
            </div>

            {highPrizeGold && (phase === "spinning" || phase === "won") && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#fde047]/80 bg-black/80 px-3 py-1 text-[11px] font-black tracking-wide text-[#fde047] shadow-lg">
                <span className="inline-flex items-center gap-1">
                  <Flame aria-hidden="true" className="h-3.5 w-3.5 text-[#f59e0b]" />
                  {theme.copy.highBadgeLabel}
                </span>
              </div>
            )}

            <WinCelebrationOverlay
              triggerKey={winVfx.triggerKey}
              payoutMinor={winVfx.payoutMinor}
              multiplierRatio={winVfx.multiplierRatio}
              reducedMotion={prefs.reducedMotion}
            />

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

            <ObsidianBullDrawers
              themeId={themeId}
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
          </div>
        </div>
      </main>
    </div>
  );
}

export function LunarRabbitOfficialGame() {
  return <ObsidianBullOfficialGame themeId="lunar-rabbit" />;
}
