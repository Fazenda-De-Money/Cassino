"use client";

import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import { LYNX_SYMBOL_BY_ID, type Grid3x3Snapshot } from "@/lib/guardian-lynx-14d/symbols";

export interface GuardianLynxSvgStageProps {
  readonly grid: Grid3x3Snapshot;
  readonly won: boolean;
  readonly visualState: VisualPresentationState;
  readonly reducedMotion: boolean;
  readonly accessibleText: string;
}

export function GuardianLynxSvgStage({
  grid,
  won,
  visualState,
  reducedMotion,
  accessibleText,
}: GuardianLynxSvgStageProps) {
  const isSpinning = visualState === "PREPARING" || visualState === "PLAYING";
  const isRevealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const showSolar = isRevealed && won;

  return (
    <div
      data-testid="guardian-lynx-svg-fallback"
      role="img"
      aria-label={`Guardião Lince Esmeralda 3×3 modo acessível · ${accessibleText}`}
      className="relative h-full w-full overflow-hidden bg-[#1e080c]"
    >
      <picture>
        <source type="image/webp" srcSet="/art/guardian-lynx-14d/lynx-temple-backdrop.webp" />
        <img
          src="/art/guardian-lynx-14d/lynx-temple-backdrop.jpg"
          alt=""
          width={720}
          height={1280}
          className="h-full w-full object-cover"
        />
      </picture>

      {/* Guardião Lince posicionado NO TOPO sob o beiral de jade */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-[8.2%] z-10 flex justify-center ${
          reducedMotion ? "" : "transition-transform duration-300"
        } ${isSpinning && !reducedMotion ? "-translate-y-1.5 scale-105" : ""}`}
      >
        {showSolar ? (
          <picture>
            <source type="image/webp" srcSet="/art/guardian-lynx-14d/rig/lynx-transformed-solar.webp" />
            <img
              src="/art/guardian-lynx-14d/rig/lynx-transformed-solar.png"
              alt="Guardião Lince em iluminação solar dourada"
              width={210}
              height={180}
              className="h-[20vh] max-h-[184px] w-auto object-contain drop-shadow-[0_0_24px_rgba(250,204,21,0.75)]"
            />
          </picture>
        ) : (
          <div className="relative flex flex-col items-center">
            <picture>
              <source type="image/webp" srcSet="/art/guardian-lynx-14d/rig/lynx-head.webp" />
              <img
                src="/art/guardian-lynx-14d/rig/lynx-head.png"
                alt="Guardião Lince Esmeralda"
                width={120}
                height={110}
                className="relative z-10 -mb-4 h-20 w-auto object-contain drop-shadow-lg"
              />
            </picture>
            <picture>
              <source type="image/webp" srcSet="/art/guardian-lynx-14d/rig/lynx-torso.webp" />
              <img
                src="/art/guardian-lynx-14d/rig/lynx-torso.png"
                alt=""
                width={150}
                height={105}
                className="h-20 w-auto object-contain drop-shadow-lg"
              />
            </picture>
          </div>
        )}
      </div>

      {/* Grade simétrica 3×3 central ampliada */}
      <div className="absolute inset-x-[6%] top-[24.2%] z-20 flex h-[44.8%] items-center justify-center gap-2 rounded-2xl border-2 border-[#e5b84b] bg-[#3b0b10]/95 p-2.5 shadow-2xl">
        {grid.columns.map((col, c) => (
          <div
            key={c}
            className="flex h-full flex-1 flex-col justify-between rounded-xl border border-[#b98b34] bg-[#f7ebd3] p-1"
          >
            {col.map((symId, r) => {
              const meta = LYNX_SYMBOL_BY_ID[symId];
              const isWinCell = isRevealed && won && grid.highlightedKeys.has(`${c}:${r}`);
              return (
                <div
                  key={`${c}-${r}`}
                  className={`flex flex-1 items-center justify-center rounded-lg ${
                    isWinCell ? "bg-[#fde047]/40 ring-2 ring-[#eab308]" : ""
                  } ${isRevealed && won && !isWinCell ? "opacity-45" : ""}`}
                >
                  <picture>
                    <source type="image/webp" srcSet={meta.webpSrc} />
                    <img src={meta.pngSrc} alt={meta.name} width={72} height={72} className="h-14 w-14 object-contain" />
                  </picture>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
