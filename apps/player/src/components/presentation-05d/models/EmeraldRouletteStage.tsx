"use client";

import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import { EmeraldRoulettePixi } from "./EmeraldRoulettePixi";
import { EmeraldRouletteSvg, type EmeraldRouletteVisualProps } from "./EmeraldRouletteSvg";

export interface EmeraldRouletteStageProps extends EmeraldRouletteVisualProps {
  useFallback: boolean;
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats?: (textures: number, tickers: number) => void;
}

export const STRICT_CSP_SVG_FALLBACK_ACTIVE = true;

export function EmeraldRouletteStage({
  useFallback,
  onFallbackRequired,
  onGpuStats,
  ...props
}: EmeraldRouletteStageProps) {
  if (useFallback || STRICT_CSP_SVG_FALLBACK_ACTIVE) {
    return <EmeraldRouletteSvg {...props} />;
  }
  return <EmeraldRoulettePixi {...props} onFallbackRequired={onFallbackRequired} onGpuStats={onGpuStats} />;
}
