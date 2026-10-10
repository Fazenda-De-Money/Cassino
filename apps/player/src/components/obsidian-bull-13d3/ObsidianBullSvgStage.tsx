"use client";

import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import { SYMBOL_BY_ID, type Grid343Snapshot } from "@/lib/obsidian-bull-13d3/symbols";

export interface ObsidianBullSvgStageProps {
  readonly grid: Grid343Snapshot;
  readonly won: boolean;
  readonly visualState: VisualPresentationState;
  readonly reducedMotion: boolean;
  readonly accessibleText: string;
}

export function ObsidianBullSvgStage({
  grid,
  won,
  visualState,
  reducedMotion,
  accessibleText,
}: ObsidianBullSvgStageProps) {
  const isSpinning = visualState === "PREPARING" || visualState === "PLAYING";
  const isRevealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const mascotSrc = isSpinning || (isRevealed && won)
    ? "/art/obsidian-bull-13d3/guardian-bull-surge"
    : "/art/obsidian-bull-13d3/guardian-bull-idle";

  return (
    <div
      data-testid="obsidian-svg-fallback"
      role="img"
      aria-label={`Touro Obsidiana modo acessível · ${accessibleText}`}
      className="relative h-full w-full overflow-hidden bg-[#090f0c]"
    >
      <picture>
        <source type="image/webp" srcSet="/art/obsidian-bull-13d3/sanctuary-backdrop.webp" />
        <img
          src="/art/obsidian-bull-13d3/sanctuary-backdrop.jpg"
          alt=""
          width={720}
          height={1280}
          className="h-full w-full object-cover"
        />
      </picture>

      {/* Moldura 3-4-3 acessível posicionada exatamente na proporção vertical */}
      <div className="absolute inset-x-[6%] top-[10.8%] flex h-[43%] items-center justify-center gap-2 rounded-2xl border-2 border-[#d9aa4c] bg-[#17130f]/95 p-2 shadow-2xl">
        {grid.columns.map((col, c) => (
          <div
            key={c}
            className={`flex flex-1 flex-col justify-between rounded-xl border border-[#b68934] bg-[#f3e6c8] p-1 ${
              c === 1 ? "h-full" : "h-[76%]"
            }`}
          >
            {col.map((symId, r) => {
              const meta = SYMBOL_BY_ID[symId];
              const isWinCell = isRevealed && won && grid.highlightedKeys.has(`${c}:${r}`);
              return (
                <div
                  key={`${c}-${r}`}
                  className={`flex flex-1 items-center justify-center rounded-lg ${
                    isWinCell ? "bg-[#fde047]/35 ring-2 ring-[#16a34a]" : ""
                  } ${isRevealed && won && !isWinCell ? "opacity-45" : ""}`}
                >
                  <picture>
                    <source type="image/webp" srcSet={meta.webpSrc} />
                    <img src={meta.pngSrc} alt={meta.name} width={68} height={68} className="h-12 w-12 object-contain" />
                  </picture>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Personagem Guardião integrado ao palco inferior */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-[16.2%] flex justify-center ${
          reducedMotion ? "" : "transition-transform duration-300"
        } ${isSpinning && !reducedMotion ? "-translate-y-2 scale-105" : ""}`}
      >
        <picture>
          <source type="image/webp" srcSet={`${mascotSrc}.webp`} />
          <img
            src={`${mascotSrc}.png`}
            alt="Guardião Touro Obsidiana"
            width={240}
            height={240}
            className="h-[25vh] max-h-[224px] w-auto object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]"
          />
        </picture>
      </div>
    </div>
  );
}
