"use client";

import dynamic from "next/dynamic";
import { Flame, RotateCw, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ArcadeBalanceBar,
  ArcadeStakeRow,
  type ArcadeHistoryChip,
} from "@/components/portfolio-10d1/ArcadeBettingHud";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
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
import type { BullGameVisualPhase } from "./ObsidianBullOfficialPixiCanvas";
import { ObsidianBullOfficialSvgFallback } from "./ObsidianBullOfficialSvgFallback";

const LazyPixiCanvas = dynamic(
  () => import("./ObsidianBullOfficialPixiCanvas").then((m) => m.ObsidianBullOfficialPixiCanvas),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#090f0c]" /> },
);

const BULL_RULES = [
  "Grade vertical assimétrica 3-4-3 com 10 linhas de leitura da esquerda para a direita.",
  "O Brasão do Guardião (Wild) substitui qualquer relíquia para completar combinações.",
  "Modo Forja Dourada pode ativar aleatoriamente (15%), espelhando colunas laterais e transformando o Touro em Ouro 24K.",
  "Sorteios auditáveis via CSPRNG no servidor (/api/play/arcade) conectados à banca FCRED compartilhada e ao controle /admin.",
] as const;

export function ObsidianBullOfficialGame() {
  const prefs = useDemoPreferences();
  const bankroll = useSessionBankroll();

  const [stakeMinor, setStakeMinor] = useState(1000);
  const [quickSpin, setQuickSpin] = useState(false);
  const [phase, setPhase] = useState<BullGameVisualPhase>("idle");
  const [grid, setGrid] = useState<Grid343Snapshot>(INITIAL_IDLE_343_GRID);
  const [won, setWon] = useState(false);
  const [goldenForgeActive, setGoldenForgeActive] = useState(false);
  const [highPrizeGold, setHighPrizeGold] = useState(false);
  const [fullBoardBonus, setFullBoardBonus] = useState(false);
  const [progress, setProgress] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPayoutMinor, setLastPayoutMinor] = useState(0);
  const [lastDeltaMinor, setLastDeltaMinor] = useState<number | null>(null);
  const [lastWinLinesCount, setLastWinLinesCount] = useState(0);
  const [history, setHistory] = useState<ArcadeHistoryChip[]>([]);
  const [winVfx, setWinVfx] = useState<{ triggerKey: string | null; payoutMinor: number; multiplierRatio: number }>({
    triggerKey: null,
    payoutMinor: 0,
    multiplierRatio: 1,
  });

  const rafRef = useRef<number | null>(null);
  const stopAudioRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stopAudioRef.current = () => prefs.getAudio()?.stopContinuous();
  }, [prefs]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopAudioRef.current?.();
    };
  }, []);

  const handleSpin = async () => {
    if (phase === "spinning" || busy) return;
    if (bankroll.balanceMinor < stakeMinor) {
      setErrorMsg("Saldo FCRED insuficiente. Use +1.000 F para recarregar.");
      return;
    }

    const stakeForRun = stakeMinor;
    prefs.getAudio()?.playUiClick("bet");
    setErrorMsg(null);
    setBusy(true);
    setLastDeltaMinor(null);
    bankroll.debit(stakeForRun);

    try {
      const res = await fetch("/api/play/arcade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "obsidian_bull_spin", stakeMinor: stakeForRun }),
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
        bankroll.credit(stakeForRun);
        setErrorMsg(data.error ?? "Não foi possível girar o Touro Obsidiana.");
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
      const fullBonus = Boolean(data.fullBoardBonus);
      const isGoldEvent = isHighPrizeGoldOutcome(isWon, multX100, forge);
      const chipLabel = isWon ? `${multRatio.toFixed(1).replace(".", ",")}×` : "0×";

      setGrid(nextGrid);
      setWon(isWon);
      setGoldenForgeActive(forge);
      setHighPrizeGold(isGoldEvent);
      setFullBoardBonus(fullBonus);

      const finishSpin = () => {
        if (isWon) {
          bankroll.credit(payout);
          prefs.getAudio()?.playWinFanfare(Math.max(1, multRatio), "slots");
          setWinVfx({ triggerKey: roundId, payoutMinor: payout, multiplierRatio: Math.max(1, multRatio) });
        } else {
          prefs.getAudio()?.onRoundReveal("slots_3x1", false, 0);
        }
        setPhase(isWon ? "won" : "lost");
        setLastPayoutMinor(payout);
        setLastDeltaMinor(payout - stakeForRun);
        setLastWinLinesCount(nextGrid.winningLines.length);
        setProgress(1);
        setHistory((prev) => [{ id: roundId, label: chipLabel, won: isWon }, ...prev.slice(0, 7)]);
      };

      if (prefs.reducedMotion) {
        setProgress(1);
        finishSpin();
        return;
      }

      const durationMs = resolveObsidianSpinDurationMs(isGoldEvent, quickSpin);
      prefs.getAudio()?.onRoundStart("slots_3x1");
      if (isGoldEvent && !prefs.reducedMotion) {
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
      bankroll.credit(stakeForRun);
      setErrorMsg("Falha de conexão com o servidor.");
    } finally {
      setBusy(false);
    }
  };

  const outcomeTone = phase === "won" ? "win" : phase === "spinning" ? "active" : "idle";
  const outcomeText = errorMsg
    ? errorMsg
    : phase === "spinning"
      ? goldenForgeActive
        ? "Forja Dourada ativada · Rolos 3-4-3 em movimento..."
        : "Rolos 3-4-3 em movimento..."
      : phase === "won"
        ? `${fullBoardBonus ? "Tabuleiro Completo ×2 · " : goldenForgeActive ? "Forja Dourada · " : ""}${lastWinLinesCount} ${lastWinLinesCount === 1 ? "linha" : "linhas"} · +${formatFcredMinor(lastPayoutMinor)}`
        : phase === "lost"
          ? "Sem combinação nesta rodada · Tente outro giro"
          : "Grade 3-4-3 · 10 linhas ativas · Escolha o valor e gire";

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

  const stageSlot = (
    <div
      data-testid="obsidian-official-stage-wrap"
      className="relative mx-auto w-full"
      style={{ maxWidth: "min(320px, max(215px, calc((100dvh - 335px) * 0.4615)))" }}
    >
      <div className="relative aspect-[432/936] w-full overflow-hidden rounded-2xl border border-[#b98c38]/65 bg-[#060a08] shadow-2xl">
        <LazyPixiCanvas
          grid={grid}
          won={won}
          phase={phase}
          highPrizeGold={highPrizeGold}
          progress={progress}
          reducedMotion={prefs.reducedMotion}
          accessibleText={outcomeText}
          onFallbackRequired={prefs.toggleFallback}
        />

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
      </div>
    </div>
  );

  const fallbackSlot = (
    <div
      className="relative mx-auto w-full"
      style={{ maxWidth: "min(320px, max(215px, calc((100dvh - 335px) * 0.4615)))" }}
    >
      <div className="relative aspect-[432/936] w-full overflow-hidden rounded-2xl border border-[#b98c38]/65 bg-[#060a08] shadow-2xl">
        <ObsidianBullOfficialSvgFallback
          grid={grid}
          won={won}
          phase={phase}
          highPrizeGold={highPrizeGold}
          reducedMotion={prefs.reducedMotion}
          accessibleText={outcomeText}
        />
        <div className="pointer-events-none absolute inset-x-[9.5%] top-[54.9%] z-10 flex h-[4.3%] items-center justify-center px-2">
          <span className="truncate text-[10px] font-black tracking-[0.06em] text-[#fde68a] uppercase sm:text-[11px]">
            {stageMarquee}
          </span>
        </div>
      </div>
    </div>
  );

  const controlsSlot = (
    <div className="space-y-3">
      <ArcadeStakeRow
        stakeMinor={stakeMinor}
        balanceMinor={bankroll.balanceMinor}
        disabled={phase === "spinning" || busy}
        onChangeStake={(next) => {
          prefs.getAudio()?.playUiClick("chip");
          setStakeMinor(next);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#94a3b8]">
          10 linhas ativas · Forja Dourada (15%)
        </span>
        <button
          type="button"
          data-testid="obsidian-bull-turbo-btn"
          aria-pressed={quickSpin}
          onClick={() => {
            prefs.getAudio()?.playUiClick("select");
            setQuickSpin((q) => !q);
          }}
          className={`inline-flex min-h-10 items-center gap-1 rounded-lg border px-3 text-xs font-extrabold transition-colors ${
            quickSpin
              ? "border-[#fde047] bg-[#3b290a] text-[#fde047]"
              : "border-[#343c52] bg-[#1f2536] text-[#cbd5e1]"
          }`}
        >
          <Zap aria-hidden="true" className="h-3.5 w-3.5" />
          Turbo
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="rounded-xl border border-amber-500/45 bg-amber-950/50 px-3 py-2 text-xs font-bold text-amber-200">
          {errorMsg}
        </p>
      )}

      <button
        type="button"
        data-testid="obsidian-bull-spin-btn"
        disabled={phase === "spinning" || busy}
        onClick={() => void handleSpin()}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#15803d] px-4 text-sm font-black tracking-wide text-white shadow-lg transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-55"
      >
        <RotateCw aria-hidden="true" className={`h-4 w-4 ${phase === "spinning" ? "animate-spin" : ""}`} />
        {phase === "spinning" ? "GIRANDO 3-4-3..." : `GIRAR · ${formatFcredMinor(stakeMinor)}`}
      </button>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Touro Obsidiana 3-4-3"
      kindLabel="Demonstração Visual Isolada"
      backHref="/catalog"
      backLabel="Catálogo"
      rules={BULL_RULES}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={outcomeTone}
      balanceBarSlot={
        <ArcadeBalanceBar
          balanceMinor={bankroll.balanceMinor}
          lastDeltaMinor={lastDeltaMinor}
          history={history}
          onRefill={() => {
            prefs.getAudio()?.playUiClick("chip");
            bankroll.refill();
          }}
        />
      }
      winVfx={winVfx}
      stageSlot={stageSlot}
      fallbackSlot={fallbackSlot}
      controlsSlot={controlsSlot}
    />
  );
}
