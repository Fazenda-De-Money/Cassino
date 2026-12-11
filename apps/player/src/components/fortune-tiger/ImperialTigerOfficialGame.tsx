"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Flame, Sparkles, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BULL_STAKE_STEPS_MINOR,
  ObsidianBullControlConsole,
  type BullDrawerTab,
} from "@/components/obsidian-bull/ObsidianBullControlConsole";
import {
  ObsidianBullDrawers,
  type AutoSpinConfig,
  type BullHistoryEntry,
  type DrawerGameOverride,
} from "@/components/obsidian-bull/ObsidianBullDrawers";
import type { BullGameVisualPhase } from "@/components/obsidian-bull/ObsidianBullOfficialPixiCanvas";
import { WinCelebrationOverlay } from "@/components/vfx/WinCelebrationOverlay";
import { useSessionBankroll } from "@/lib/client/session-bankroll";
import {
  INITIAL_IDLE_TIGER_GRID,
  isTigerGoldOutcome,
  resolveTigerRespinStepDurationMs,
  resolveTigerSpinDurationMs,
  TIGER_SYMBOL_BY_ID,
  TIGER_SYMBOLS,
  type Tiger3x3Columns,
  type TigerGridSnapshot,
  type TigerRespinStep,
  type TigerSymbolId,
} from "@/lib/fortune-tiger/engine";
import { startBackgroundSafeLoop } from "@/lib/motion/background-safe-loop";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";
import { ImperialTigerSvgFallback } from "./ImperialTigerSvgFallback";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { readCsrfToken, sessionErrorMessage } from "@/lib/client/api";

const LazyTigerPixiCanvas = dynamic(
  () => import("./ImperialTigerPixiCanvas").then((m) => m.ImperialTigerPixiCanvas),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#160406]" /> },
);

const TIGER_DRAWER_OVERRIDE: DrawerGameOverride = {
  titlePaytable: "Tabela de Pagamentos · 3×3",
  paytableBanner:
    "5 Linhas da Fortuna (3×3): Recurso Tigre da Fortuna trava o símbolo sorteado e gira até 9/9. Todas as 9 casas premiadas ativam Multiplicador ×10 (até 2.500×)!",
  rulesIntro:
    "Tigre Imperial 3×3 avalia 5 linhas de pagamento da esquerda para a direita com Coringa Tigre Wild, Respin progressivo com símbolos fixados e multiplicador ×10 quando todo o tabuleiro participa de prêmios.",
  spinRuleDesc:
    "Inicia o giro 3×3. Toque no palco ou aperte Espaço durante o giro para parada rápida; segure Espaço para giros contínuos.",
  historyHighTag: "Tigre da Fortuna",
  symbols: TIGER_SYMBOLS,
};

export function ImperialTigerOfficialGame() {
  const returnHref = useGameReturnHref();
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [quickSpin, setQuickSpin] = useState(false);
  const [phase, setPhase] = useState<BullGameVisualPhase>("idle");
  const [grid, setGrid] = useState<TigerGridSnapshot>(INITIAL_IDLE_TIGER_GRID);
  const [won, setWon] = useState(false);
  const [highPrizeGold, setHighPrizeGold] = useState(false);
  const [x10Active, setX10Active] = useState(false);
  const [respinActive, setRespinActive] = useState(false);
  const [respinStepLabel, setRespinStepLabel] = useState<string | null>(null);
  const [respinTargetSymbol, setRespinTargetSymbol] = useState<TigerSymbolId | null>(null);
  const [respinPrevLockedKeys, setRespinPrevLockedKeys] = useState<string[]>([]);
  const [respinLockedKeys, setRespinLockedKeys] = useState<string[]>([]);
  const [respinNewlyLockedKeys, setRespinNewlyLockedKeys] = useState<string[]>([]);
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

  const stopLoopRef = useRef<(() => void) | null>(null);
  const respinPauseTimerRef = useRef<number | null>(null);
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
      stopLoopRef.current?.();
      stopLoopRef.current = null;
      if (respinPauseTimerRef.current !== null) window.clearTimeout(respinPauseTimerRef.current);
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
      stopAudioRef.current?.();
    };
  }, []);

  // Trilha sonora contínua em segundo plano: inicia no primeiro gesto
  useEffect(() => {
    const audio = getAudio();
    if (!audio || !soundEnabled) {
      audio?.stopBackgroundMusic();
      return;
    }

    const startBgm = () => {
      audio.startBackgroundMusic("imperial_tiger_festival");
    };

    window.addEventListener("pointerdown", startBgm, { passive: true });
    window.addEventListener("keydown", startBgm, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", startBgm);
      window.removeEventListener("keydown", startBgm);
    };
  }, [getAudio, soundEnabled]);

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
    stopLoopRef.current?.();
    stopLoopRef.current = null;
    if (respinPauseTimerRef.current !== null) {
      window.clearTimeout(respinPauseTimerRef.current);
      respinPauseTimerRef.current = null;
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
        headers: { "Content-Type": "application/json", "x-csrf-token": readCsrfToken() },
        body: JSON.stringify({ action: "imperial_tiger_spin", stakeMinor: currentStake }),
      });
      const data = (await res.json()) as {
        roundId?: string;
        columns?: Tiger3x3Columns;
        winningLines?: number[];
        highlightedKeys?: string[];
        respinTriggered?: boolean;
        respinTargetSymbol?: TigerSymbolId | null;
        respinSteps?: TigerRespinStep[];
        x10Multiplier?: boolean;
        multiplierX100?: number;
        payoutMinor?: number;
        won?: boolean;
        error?: string;
      };

      if (!res.ok || !data.roundId || !data.columns) {
        bankroll.credit(currentStake);
        setErrorMsg(sessionErrorMessage(res.status) ?? data.error ?? "Erro ao processar giro no Tigre Imperial 3×3.");
        stopAutoSpin();
        return;
      }

      const roundId = data.roundId;
      const finalGrid: TigerGridSnapshot = {
        columns: data.columns,
        winningLines: data.winningLines ?? [],
        highlightedKeys: new Set(data.highlightedKeys ?? []),
      };
      const isWon = Boolean(data.won && (data.payoutMinor ?? 0) > 0);
      const payout = data.payoutMinor ?? 0;
      const multX100 = data.multiplierX100 ?? 0;
      const multRatio = multX100 / 100;
      const respinTriggered = Boolean(data.respinTriggered && (data.respinSteps?.length ?? 0) > 0);
      const respinSteps = data.respinSteps ?? [];
      const x10Triggered = Boolean(data.x10Multiplier);
      const isGoldEvent = isTigerGoldOutcome(isWon, multX100, respinTriggered, x10Triggered);
      const nowLabel = new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      setWon(isWon);
      setHighPrizeGold(isGoldEvent);
      setX10Active(x10Triggered);

      const finishSpin = () => {
        finishSpinRef.current = null;
        setGrid(finalGrid);
        setRespinActive(false);
        setRespinStepLabel(null);
        setRespinNewlyLockedKeys([]);
        if (isWon) {
          bankroll.credit(payout);
          prefs.getAudio()?.playWinFanfare(Math.max(1, multRatio), "slots", "imperial_tiger_festival");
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
            winningLinesCount: finalGrid.winningLines.length,
            goldenForge: respinTriggered || x10Triggered,
            won: isWon,
          },
          ...prev.slice(0, 29),
        ]);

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

      if (respinTriggered) {
        const stepDurMs = resolveTigerRespinStepDurationMs(quickSpin);
        const pauseMs = quickSpin ? 140 : 280;
        const estTotalMs = Math.min(4800, respinSteps.length * (stepDurMs + pauseMs));
        prefs.getAudio()?.onRoundStart("slots_3x1");
        prefs.getAudio()?.startGoldenForgeMusic(estTotalMs, "imperial_tiger_festival");
        setPhase("spinning");
        setRespinActive(true);
        setRespinTargetSymbol(data.respinTargetSymbol ?? null);

        const runStep = (idx: number, prevLocked: string[]) => {
          const step = respinSteps[idx];
          if (!step || !finishSpinRef.current) {
            finishSpinRef.current?.();
            return;
          }
          setGrid({ columns: step.columns, winningLines: [], highlightedKeys: new Set() });
          setRespinPrevLockedKeys(prevLocked);
          setRespinLockedKeys(step.lockedKeys);
          setRespinNewlyLockedKeys(step.newlyLockedKeys);
          setRespinStepLabel(`RESPIN #${idx + 1} · ${step.lockedKeys.length}/9`);
          setProgress(0);

          const startTs = performance.now();
          stopLoopRef.current?.();
          stopLoopRef.current = startBackgroundSafeLoop((now) => {
            const p = Math.min(1, (now - startTs) / stepDurMs);
            setProgress(p);
            if (p < 1) return true;
            stopLoopRef.current = null;
            if (step.newlyLockedKeys.length > 0) {
              prefs.getAudio()?.playMinesGem(Math.min(7, step.lockedKeys.length));
            }
            if (idx + 1 < respinSteps.length && finishSpinRef.current) {
              respinPauseTimerRef.current = window.setTimeout(() => {
                respinPauseTimerRef.current = null;
                runStep(idx + 1, step.lockedKeys);
              }, pauseMs);
            } else {
              finishSpinRef.current?.();
            }
            return false;
          });
        };

        runStep(0, []);
        return;
      }

      // Giro normal 3×3 contínuo sem teleporte
      setGrid(finalGrid);
      setRespinActive(false);
      setRespinStepLabel(null);
      setRespinPrevLockedKeys([]);
      setRespinLockedKeys([]);
      setRespinNewlyLockedKeys([]);

      const durationMs = resolveTigerSpinDurationMs(isGoldEvent, quickSpin);
      prefs.getAudio()?.onRoundStart("slots_3x1");
      if (isGoldEvent) {
        prefs.getAudio()?.startGoldenForgeMusic(durationMs, "imperial_tiger_festival");
      }
      setPhase("spinning");
      setProgress(0);

      const startTs = performance.now();
      stopLoopRef.current?.();
      stopLoopRef.current = startBackgroundSafeLoop((now) => {
        const p = Math.min(1, (now - startTs) / durationMs);
        setProgress(p);
        prefs.getAudio()?.onRoundProgress("slots_3x1", p);
        if (p < 1) return true;
        stopLoopRef.current = null;
        finishSpin();
        return false;
      });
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

  const targetMeta = respinTargetSymbol ? TIGER_SYMBOL_BY_ID[respinTargetSymbol] : null;
  const stageMarquee =
    phase === "spinning"
      ? respinActive
        ? `TIGRE DA FORTUNA · ${respinStepLabel ?? "RESPIN"}`
        : "ROLETANDO AS 5 LINHAS DA FORTUNA..."
      : phase === "won"
        ? x10Active
          ? `MULTIPLICADOR ×10 · +${formatFcredMinor(lastPayoutMinor)}`
          : `VITÓRIA · +${formatFcredMinor(lastPayoutMinor)}`
        : "5 LINHAS · TIGRE DA FORTUNA ×10";

  const accessibleText =
    phase === "won"
      ? `${x10Active ? "Multiplicador ×10! " : ""}Vitória +${formatFcredMinor(lastPayoutMinor)}`
      : phase === "spinning"
        ? respinActive
          ? "Recurso Tigre da Fortuna em andamento"
          : "Cilindros 3×3 girando"
        : "Tigre Imperial 3×3 pronto para jogar";

  return (
    <div
      id="portfolio-game-surface"
      data-testid="portfolio-game-shell"
      className="cz-mobile-surface flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#160406] text-[#f8fafc]"
    >
      <main id="main-content" className="relative flex h-full w-full items-center justify-center overflow-hidden p-0">
        <h1 className="sr-only">Tigre Imperial 3×3</h1>

        <div
          data-testid="imperial-tiger-stage-wrap"
          onClick={() => {
            if (phase === "spinning") handleQuickStop();
          }}
          className="relative mx-auto flex h-full w-full cursor-pointer select-none items-center justify-center"
          style={{ maxWidth: "min(100vw, 480px, calc(100dvh * 0.4615))" }}
        >
          <div className="relative aspect-[432/936] max-h-[100dvh] w-full overflow-hidden bg-[#160406] shadow-2xl sm:rounded-2xl sm:border sm:border-[#e8b94a]/70">
            {prefs.fallbackActive ? (
              <ImperialTigerSvgFallback
                grid={grid}
                won={won}
                phase={phase}
                highPrizeGold={highPrizeGold}
                x10Active={x10Active}
                respinActive={respinActive}
                respinLockedKeys={respinLockedKeys}
                reducedMotion={prefs.reducedMotion}
                accessibleText={accessibleText}
              />
            ) : (
              <LazyTigerPixiCanvas
                grid={grid}
                won={won}
                phase={phase}
                highPrizeGold={highPrizeGold}
                x10Active={x10Active}
                respinActive={respinActive}
                respinTargetSymbol={respinTargetSymbol}
                respinPrevLockedKeys={respinPrevLockedKeys}
                respinLockedKeys={respinLockedKeys}
                respinNewlyLockedKeys={respinNewlyLockedKeys}
                progress={progress}
                reducedMotion={prefs.reducedMotion}
                accessibleText={accessibleText}
                onFallbackRequired={prefs.toggleFallback}
              />
            )}

            <Link
              href={returnHref}
              data-testid="portfolio-back-link"
              aria-label="Voltar para Catálogo"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-2.5 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e8b94a]/70 bg-[#2b080c]/85 text-[#fde68a] shadow-lg backdrop-blur-sm transition-colors hover:border-[#fde047] hover:bg-[#450a0a]/95"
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
              className="absolute top-2.5 right-2.5 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e8b94a]/70 bg-[#2b080c]/85 text-[#f8fafc] shadow-lg backdrop-blur-sm transition-colors hover:border-[#fde047] hover:bg-[#450a0a]/95"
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

            {/* Alinhado à placa Marquee do gabinete (y: 678..722 em 432×936) */}
            <div className="pointer-events-none absolute inset-x-[9.5%] top-[72.4%] z-10 flex h-[4.7%] items-center justify-center px-2">
              <span className="truncate text-[10px] font-black tracking-[0.06em] text-[#fde68a] uppercase sm:text-[11px]">
                {stageMarquee}
              </span>
            </div>

            {((respinActive && phase === "spinning") || (x10Active && phase === "won")) && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#fde047]/85 bg-black/80 px-3 py-1 text-[11px] font-black tracking-wide text-[#fde047] shadow-lg">
                {x10Active && phase === "won" ? (
                  <span className="inline-flex items-center gap-1">
                    <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-[#fde047]" />
                    TABULEIRO CHEIO ×10!
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Flame aria-hidden="true" className="h-3.5 w-3.5 text-[#f59e0b]" />
                    RESPIN{targetMeta ? ` · ${targetMeta.name.toUpperCase()}` : ""}
                  </span>
                )}
              </div>
            )}

            <WinCelebrationOverlay
              triggerKey={winVfx.triggerKey}
              payoutMinor={winVfx.payoutMinor}
              multiplierRatio={winVfx.multiplierRatio}
              reducedMotion={prefs.reducedMotion}
            />

            <ObsidianBullControlConsole
              variant="imperial-crimson"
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
              override={TIGER_DRAWER_OVERRIDE}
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
