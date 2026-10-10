"use client";

import type { BullGameVisualPhase } from "@/components/obsidian-bull/ObsidianBullOfficialPixiCanvas";
import { TIGER_SYMBOL_BY_ID, type TigerGridSnapshot } from "@/lib/fortune-tiger/engine";

export interface ImperialTigerSvgFallbackProps {
  readonly grid: TigerGridSnapshot;
  readonly won: boolean;
  readonly phase: BullGameVisualPhase;
  readonly highPrizeGold: boolean;
  readonly x10Active: boolean;
  readonly respinActive: boolean;
  readonly respinLockedKeys: readonly string[];
  readonly reducedMotion: boolean;
  readonly accessibleText: string;
}

export function ImperialTigerSvgFallback({
  grid,
  won,
  phase,
  highPrizeGold,
  x10Active,
  respinActive,
  respinLockedKeys,
  reducedMotion,
  accessibleText,
}: ImperialTigerSvgFallbackProps) {
  const isSpinning = phase === "spinning";
  const isRevealed = phase === "won" || phase === "lost";
  const showGold = highPrizeGold && (phase === "won" || phase === "spinning");
  const mascotSrc = showGold
    ? "/art/imperial-tiger/golden.webp"
    : isSpinning
      ? "/art/imperial-tiger/gesture.webp"
      : "/art/imperial-tiger/idle.webp";
  const backdropSrc = showGold ? "/art/imperial-tiger/backdrop-gold.webp" : "/art/imperial-tiger/backdrop.webp";
  const lockedSet = new Set(respinLockedKeys);

  return (
    <div
      data-testid="imperial-tiger-svg-fallback"
      role="img"
      aria-label={`Tigre Imperial 3×3 SVG · ${accessibleText}`}
      className="relative h-full w-full overflow-hidden bg-[#160406]"
    >
      <svg viewBox="0 0 432 936" className="h-full w-full">
        <image href={backdropSrc} x="0" y="0" width="432" height="936" preserveAspectRatio="xMidYMid slice" />
      </svg>

      {/* Mascote Tigre Imperial atrás do telhado superior do gabinete */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-[5%] flex justify-center ${
          reducedMotion ? "" : "transition-transform duration-300"
        } ${isSpinning && !reducedMotion ? "-translate-y-1.5 scale-105" : ""}`}
      >
        <svg viewBox="0 0 280 280" className="h-[29vh] max-h-[270px] w-auto">
          <image href={mascotSrc} x="10" y="10" width="260" height="260" preserveAspectRatio="xMidYMax meet" />
        </svg>
      </div>

      {/* Gabinete 3×3 Carmesim & Ouro 24K sobrepondo a base do Tigre */}
      <div className="absolute inset-x-[6%] top-[33%] rounded-2xl border-2 border-[#e8b94a] bg-[#2b080c]/96 p-2 shadow-2xl">
        <div
          className={`mx-auto mb-1.5 w-fit rounded-full border px-3 py-0.5 text-xs font-black tracking-wider ${
            x10Active && phase === "won"
              ? "border-[#fde047] bg-[#14532d] text-[#fef08a] shadow-[0_0_16px_rgba(250,204,21,0.7)]"
              : "border-[#e8b94a]/75 bg-[#450a0a] text-[#fde68a]"
          }`}
        >
          ×10
        </div>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#b68934] bg-[#3a140d] p-1.5">
          {grid.columns.map((col, c) => (
            <div key={c} className="flex flex-col gap-1.5 rounded-lg bg-[#f7ebd1] p-1">
              {col.map((symId, r) => {
                const key = `${c}:${r}`;
                const meta = symId ? TIGER_SYMBOL_BY_ID[symId] : null;
                const isWinCell = isRevealed && won && grid.highlightedKeys.has(key);
                const isLocked = respinActive && lockedSet.has(key);
                return (
                  <div
                    key={key}
                    className={`flex aspect-square items-center justify-center rounded-lg ${
                      isWinCell
                        ? "bg-[#fde047]/45 ring-2 ring-[#dc2626]"
                        : isLocked
                          ? "bg-[#fef08a]/35 ring-2 ring-[#f59e0b]"
                          : ""
                    } ${isRevealed && won && !isWinCell ? "opacity-45" : ""}`}
                  >
                    {meta ? (
                      <svg viewBox="0 0 64 64" className="h-12 w-12">
                        <image href={meta.webpSrc} x="0" y="0" width="64" height="64" preserveAspectRatio="xMidYMid meet" />
                      </svg>
                    ) : (
                      <span className="h-8 w-8 rounded-full border border-dashed border-[#c5a264]/60" />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
