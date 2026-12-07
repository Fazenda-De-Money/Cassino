"use client";

import {
  FORTUNE_343_THEMES,
  type Fortune343GridSnapshot,
  type Fortune343ThemeId,
} from "@/lib/obsidian-bull/fortune-343-themes";
import type { BullGameVisualPhase } from "./ObsidianBullOfficialPixiCanvas";

export interface ObsidianBullOfficialSvgFallbackProps {
  readonly themeId?: Fortune343ThemeId;
  readonly grid: Fortune343GridSnapshot;
  readonly won: boolean;
  readonly phase: BullGameVisualPhase;
  readonly highPrizeGold: boolean;
  readonly reducedMotion: boolean;
  readonly accessibleText: string;
}

export function ObsidianBullOfficialSvgFallback({
  themeId = "obsidian-bull",
  grid,
  won,
  phase,
  highPrizeGold,
  reducedMotion,
  accessibleText,
}: ObsidianBullOfficialSvgFallbackProps) {
  const theme = FORTUNE_343_THEMES[themeId];
  const isSpinning = phase === "spinning";
  const isRevealed = phase === "won" || phase === "lost";
  const showGold = highPrizeGold && (phase === "won" || phase === "spinning");
  const mascotSrc = showGold
    ? theme.assets.mascotGold
    : isSpinning
      ? theme.assets.mascotGesture
      : theme.assets.mascotIdle;
  const backdropSrc = showGold ? theme.assets.backdropGold : theme.assets.backdrop;

  return (
    <div
      data-testid="obsidian-official-svg-fallback"
      role="img"
      aria-label={`${theme.copy.svgAriaPrefix} · ${accessibleText}`}
      className="relative h-full w-full overflow-hidden bg-[#090f0c]"
    >
      <svg viewBox="0 0 432 936" className="h-full w-full">
        <defs>
          <linearGradient id="obFloorFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#050907" stopOpacity="0" />
            <stop offset="55%" stopColor="#050907" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#050907" stopOpacity="0.96" />
          </linearGradient>
        </defs>
        <image href={backdropSrc} x="0" y="0" width="432" height="936" preserveAspectRatio="xMidYMid slice" />
      </svg>

      {/* Moldura 3-4-3 acessível */}
      <div className="absolute inset-x-[6%] top-[10.8%] flex h-[43%] items-center justify-center gap-2 rounded-2xl border-2 border-[#d9aa4c] bg-[#17130f]/95 p-2 shadow-2xl">
        {grid.columns.map((col, c) => (
          <div
            key={c}
            className={`flex flex-1 flex-col justify-between rounded-xl border border-[#b68934] bg-[#f3e6c8] p-1 ${
              c === 1 ? "h-full" : "h-[76%]"
            }`}
          >
            {col.map((symId, r) => {
              const meta = theme.symbolById[symId] ?? theme.symbols[theme.symbols.length - 1]!;
              const isWinCell = isRevealed && won && grid.highlightedKeys.has(`${c}:${r}`);
              return (
                <div
                  key={`${c}-${r}`}
                  className={`flex flex-1 items-center justify-center rounded-lg ${
                    isWinCell ? "bg-[#fde047]/35 ring-2 ring-[#16a34a]" : ""
                  } ${isRevealed && won && !isWinCell ? "opacity-45" : ""}`}
                >
                  <svg viewBox="0 0 64 64" className="h-11 w-11">
                    <image href={meta.webpSrc} x="0" y="0" width="64" height="64" preserveAspectRatio="xMidYMid meet" />
                  </svg>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Touro Guardião integrado ao palco */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-[11%] flex justify-center ${
          reducedMotion ? "" : "transition-transform duration-300"
        } ${isSpinning && !reducedMotion ? "-translate-y-2 scale-105" : ""}`}
      >
        <svg viewBox="0 0 280 280" className="h-[25vh] max-h-[255px] w-auto">
          <image href={mascotSrc} x="10" y="10" width="260" height="260" preserveAspectRatio="xMidYMax meet" />
        </svg>
      </div>
    </div>
  );
}
