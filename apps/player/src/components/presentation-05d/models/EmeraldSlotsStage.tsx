"use client";

import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import { EmeraldSlotsPixi } from "./EmeraldSlotsPixi";
import { EmeraldSlotsSvg, type EmeraldSlotsVisualProps } from "./EmeraldSlotsSvg";

export interface EmeraldSlotsStageProps extends EmeraldSlotsVisualProps {
  useFallback: boolean;
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats?: (textures: number, tickers: number) => void;
}

export const STRICT_CSP_SVG_FALLBACK_ACTIVE = true;

export function EmeraldSlotsStage({
  useFallback,
  onFallbackRequired,
  onGpuStats,
  ...props
}: EmeraldSlotsStageProps) {
  if (useFallback || STRICT_CSP_SVG_FALLBACK_ACTIVE) {
    return <EmeraldSlotsSvg {...props} />;
  }
  return <EmeraldSlotsPixi {...props} onFallbackRequired={onFallbackRequired} onGpuStats={onGpuStats} />;
}
