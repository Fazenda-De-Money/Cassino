"use client";

import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import { HARE_SYMBOL_BY_ID, type HareGrid343Snapshot } from "@/lib/jade-hare-14d4/symbols";

export interface JadeHareSvgStageProps {
  readonly grid: HareGrid343Snapshot;
  readonly won: boolean;
  readonly visualState: VisualPresentationState;
  readonly reducedMotion: boolean;
  readonly accessibleText: string;
}

export function JadeHareSvgStage({
  grid,
  won,
  visualState,
  reducedMotion,
  accessibleText,
}: JadeHareSvgStageProps) {
  const isSpinning = visualState === "PREPARING" || visualState === "PLAYING";
  const isRevealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const mascotSrc =
    isRevealed && won
      ? "/art/games/jade-hare/character-poses/hare-celebrate-gold"
      : "/art/games/jade-hare/character-poses/hare-foreground-leap";

  return (
    <div
      data-testid="jade-hare-svg-fallback"
      role="img"
      aria-label={`Lebre de Jade 3-4-3 modo acessível · ${accessibleText}`}
      className="relative h-full w-full overflow-hidden bg-[#0f0c29]"
    >
      <picture>
        <source type="image/webp" srcSet="/art/games/jade-hare/backgrounds/hare-neon-pagoda.webp" />
        <img
          src="/art/games/jade-hare/backgrounds/hare-neon-pagoda.jpg"
          alt=""
          width={720}
          height={1280}
          className="h-full w-full object-cover"
        />
      </picture>

      {/* Lebre de Jade NO TOPO sob beiral azul-índigo */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-[5%] z-10 flex justify-center ${
          reducedMotion ? "" : "transition-transform duration-300"
        } ${isSpinning && !reducedMotion ? "-translate-y-1.5 scale-105" : ""}`}
      >
        <picture>
          <source type="image/webp" srcSet={`${mascotSrc}.webp`} />
          <img
            src={`${mascotSrc}.png`}
            alt="Guardião Lebre de Jade"
            width={180}
            height={180}
            className="h-[19vh] max-h-[172px] w-auto object-contain drop-shadow-[0_0_20px_rgba(250,204,21,0.55)]"
          />
        </picture>
      </div>

      {/* Grade 3-4-3 acessível */}
      <div className="absolute inset-x-[6%] top-[24.2%] z-20 flex h-[45.5%] items-center justify-center gap-2 rounded-2xl border-2 border-[#f4cb58] bg-[#16194a]/95 p-2 shadow-2xl">
        {grid.columns.map((col, c) => (
          <div
            key={c}
            className={`flex flex-1 flex-col justify-between rounded-xl border border-[#f4cb58]/80 bg-[#1b2b7a] p-1 ${
              c === 1 ? "h-full" : "h-[76%]"
            }`}
          >
            {col.map((symId, r) => {
              const meta = HARE_SYMBOL_BY_ID[symId];
              const badge = grid.prizeBadges[`${c}:${r}`];
              const isWin = isRevealed && won && grid.highlightedKeys.has(`${c}:${r}`);
              return (
                <div
                  key={`${c}-${r}`}
                  className={`relative flex flex-1 items-center justify-center rounded-lg ${
                    isWin ? "bg-[#fde047]/30 ring-2 ring-[#facc15]" : ""
                  }`}
                >
                  <picture>
                    <source type="image/webp" srcSet={meta.webpSrc} />
                    <img src={meta.pngSrc} alt={meta.name} width={64} height={64} className="h-12 w-12 object-contain" />
                  </picture>
                  {badge ? (
                    <span className="absolute rounded bg-[#451a03]/85 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#fef08a]">
                      {badge}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
