"use client";

import type { LynxExpressionId, LynxPoseId } from "@/lib/guardian-lynx-14d/scene-controller";
import { LYNX_SYMBOL_BY_ID, type Grid3x3Snapshot } from "@/lib/guardian-lynx-14d/symbols";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";

export interface GuardianLynxSvgStageProps {
  readonly grid: Grid3x3Snapshot;
  readonly won: boolean;
  readonly visualState: VisualPresentationState;
  readonly expression?: LynxExpressionId;
  readonly pose?: LynxPoseId;
  readonly goldenActive?: boolean;
  readonly reducedMotion: boolean;
  readonly accessibleText: string;
}

export function GuardianLynxSvgStage({
  grid,
  won,
  visualState,
  expression = "neutral",
  pose = "standing",
  goldenActive = false,
  reducedMotion,
  accessibleText,
}: GuardianLynxSvgStageProps) {
  const isSpinning = visualState === "PREPARING" || visualState === "PLAYING";
  const isRevealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const showGold = goldenActive || pose === "golden_pose" || (isRevealed && won);

  return (
    <div
      data-testid="guardian-lynx-svg-fallback"
      role="img"
      aria-label={`Guardião Lynx Templo de Jade 3×3 modo acessível · ${accessibleText}`}
      className="relative h-full w-full overflow-hidden bg-[#121212]"
    >
      <img
        src="/art/games/guardian-lynx/backgrounds/temple-bg.webp"
        alt=""
        width={1080}
        height={1920}
        className="h-full w-full object-cover"
      />

      <div
        className={`pointer-events-none absolute inset-x-0 top-[7.5%] z-10 flex justify-center ${
          reducedMotion ? "" : "transition-transform duration-300"
        } ${isSpinning && !reducedMotion ? "-translate-y-1 scale-105" : ""}`}
      >
        {showGold ? (
          <img
            src="/art/games/guardian-lynx/poses/golden_pose.webp"
            alt="Guardião Lynx em transformação dourada"
            width={200}
            height={220}
            className="h-[22vh] max-h-[196px] w-auto object-contain drop-shadow-[0_0_24px_rgba(217,181,106,0.75)]"
          />
        ) : (
          <div className="relative flex flex-col items-center">
            <img
              src={`/art/games/guardian-lynx/expressions/${expression}.webp`}
              alt="Guardião Lynx"
              width={136}
              height={136}
              className="relative z-10 -mb-6 h-24 w-auto object-contain drop-shadow-lg"
            />
            <img
              src="/art/games/guardian-lynx/rig/torso_armor.webp"
              alt=""
              width={140}
              height={120}
              className="h-20 w-auto object-contain drop-shadow-lg"
            />
          </div>
        )}
      </div>

      <div className="absolute inset-x-[6%] top-[24.2%] z-20 flex h-[44.8%] items-center justify-center gap-2 rounded-2xl border-2 border-[#B88245] bg-[#121212]/95 p-2.5 shadow-2xl">
        {grid.columns.map((col, c) => (
          <div
            key={c}
            className="flex h-full flex-1 flex-col justify-between rounded-xl border border-[#2b483a] bg-[#11241d] p-1"
          >
            {col.map((symId, r) => {
              const meta = LYNX_SYMBOL_BY_ID[symId];
              const isWinCell = isRevealed && won && grid.highlightedKeys.has(`${c}:${r}`);
              return (
                <div
                  key={`${c}-${r}`}
                  className={`flex flex-1 items-center justify-center rounded-lg ${
                    isWinCell ? "bg-[#B88245]/30 ring-2 ring-[#E4B779]" : ""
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
