"use client";

import { Gem, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { useState } from "react";
import { PortfolioGameShell } from "@/components/portfolio-10d1/PortfolioGameShell";
import { MINES_SCENARIOS } from "@/lib/portfolio-10d1/demo-scenarios";
import { useDemoPreferences } from "@/lib/portfolio-10d1/use-demo-preferences";

const GRID_SIZE = 25;
const COLS = ["A", "B", "C", "D", "E"] as const;

function coordLabel(idx: number): string {
  return `${COLS[idx % 5]}${Math.floor(idx / 5) + 1}`;
}

export function MinesVisualDemo() {
  const prefs = useDemoPreferences();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [revealed, setRevealed] = useState<readonly number[]>([]);

  const scenario = MINES_SCENARIOS[scenarioIdx] ?? MINES_SCENARIOS[0]!;
  const mineSet = new Set(scenario.mineIndices);
  const revealedSet = new Set(revealed);
  const hitMine = revealed.some((idx) => mineSet.has(idx));
  const gemsCount = revealed.filter((idx) => !mineSet.has(idx)).length;

  const handleTileClick = (idx: number) => {
    if (revealedSet.has(idx) || hitMine) return;
    setRevealed((prev) => [...prev, idx]);
    prefs.playCue(mineSet.has(idx) ? "reveal" : "start");
  };

  const handleStepOrReset = () => {
    if (hitMine) {
      setRevealed([]);
      return;
    }
    const nextSafe = scenario.demoRevealOrder.find((idx) => !revealedSet.has(idx));
    if (typeof nextSafe === "number") {
      setRevealed((prev) => [...prev, nextSafe]);
      prefs.playCue("start");
      return;
    }
    setRevealed([]);
  };

  const handleCycleScenario = () => {
    setScenarioIdx((prev) => (prev + 1) % MINES_SCENARIOS.length);
    setRevealed([]);
  };

  const outcomeText = hitMine
    ? `Marcador oculto revelado · ${gemsCount} gemas encontradas neste mapa`
    : revealed.length === 0
      ? `Toque nas casas ou use o botão · ${scenario.label}`
      : `${gemsCount} gemas reveladas · nenhuma mina atingida`;

  const stageBoard = (
    <div data-testid="mines-visual-board" className="mx-auto flex w-full max-w-[348px] flex-col items-center gap-3 py-1">
      <div className="flex w-full items-center justify-between px-1 text-xs font-bold text-[var(--muted-foreground)]">
        <span>{scenario.label}</span>
        <span className="tabular-nums text-[var(--foreground)]">Gemas: {gemsCount}</span>
      </div>

      <div role="group" aria-label="Tabuleiro 5 por 5 de Minas Esmeralda" className="grid w-full grid-cols-5 gap-2">
        {Array.from({ length: GRID_SIZE }, (_, idx) => {
          const isOpen = revealedSet.has(idx);
          const isMine = mineSet.has(idx);
          const label = coordLabel(idx);
          return (
            <button
              key={idx}
              type="button"
              data-testid={`mines-tile-${idx}`}
              onClick={() => handleTileClick(idx)}
              disabled={isOpen || hitMine}
              aria-label={
                isOpen
                  ? `${label}: ${isMine ? "Mina oculta" : "Gema esmeralda"}`
                  : `Revelar casa ${label}`
              }
              className={`relative flex aspect-square min-h-[48px] items-center justify-center rounded-xl border text-sm font-extrabold ${
                prefs.reducedMotion ? "" : "transition-transform duration-150 active:scale-95"
              } ${
                isOpen
                  ? isMine
                    ? "border-amber-400/80 bg-gradient-to-br from-[#3a2510] to-[#1a120a] text-amber-300 shadow-inner"
                    : "border-[var(--primary)] bg-gradient-to-br from-[#124a31] to-[#0a261a] text-[#4ade80] shadow-inner"
                  : "border-[var(--border)] bg-gradient-to-b from-[#232836] to-[#151822] text-[var(--muted-foreground)] hover:border-[var(--accent-gold)]/70"
              }`}
            >
              {isOpen ? (
                isMine ? (
                  <Sparkles aria-hidden="true" className="h-5 w-5" />
                ) : (
                  <Gem aria-hidden="true" className="h-5 w-5" />
                )
              ) : (
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-white/15" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const fallbackView = (
    <div data-testid="mines-fallback" className="space-y-3 p-2 text-sm">
      <div className="flex items-center justify-between font-bold">
        <span>Modo Acessível · {scenario.label}</span>
        <span>Gemas: {gemsCount}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5 text-center text-xs font-bold">
        {Array.from({ length: GRID_SIZE }, (_, idx) => {
          const isOpen = revealedSet.has(idx);
          const isMine = mineSet.has(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleTileClick(idx)}
              disabled={isOpen || hitMine}
              className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-1"
            >
              {coordLabel(idx)} {isOpen ? (isMine ? "MINA" : "GEMA") : "·"}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <PortfolioGameShell
      title="Mines Esmeralda"
      kindLabel="Demonstração Visual Isolada"
      rules={[
        "Grade 5×5 baseada em mapas sintéticos predefinidos no cliente.",
        "Cada casa revela uma gema esmeralda ou marcador oculto do mapa.",
        "Demonstração visual educativa sem RNG, apostas ou fluxo monetário.",
      ]}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={prefs.toggleSound}
      reducedMotion={prefs.reducedMotion}
      onToggleReducedMotion={prefs.toggleReducedMotion}
      fallbackActive={prefs.fallbackActive}
      onToggleFallback={prefs.toggleFallback}
      outcomeText={outcomeText}
      outcomeTone={hitMine ? "neutral" : gemsCount > 0 ? "win" : "idle"}
      stageSlot={stageBoard}
      fallbackSlot={fallbackView}
      controlsSlot={
        <>
          <button
            type="button"
            data-testid="portfolio-primary-cta"
            onClick={handleStepOrReset}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-base font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
          >
            {hitMine || gemsCount >= scenario.demoRevealOrder.length ? (
              <>
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                <span>Reiniciar Tabuleiro</span>
              </>
            ) : (
              <span>Revelar Próxima Gema</span>
            )}
          </button>
          <button
            type="button"
            data-testid="portfolio-scenario-btn"
            onClick={handleCycleScenario}
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Mapa {scenarioIdx + 1}/{MINES_SCENARIOS.length}</span>
          </button>
        </>
      }
    />
  );
}
