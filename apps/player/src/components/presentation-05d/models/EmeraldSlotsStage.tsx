"use client";

import type { FallbackReason } from "@/lib/presentation/use-presentation-controller";
import { EmeraldSlotsPixi } from "./EmeraldSlotsPixi";
import { EmeraldSlotsSvg, type EmeraldSlotsVisualProps } from "./EmeraldSlotsSvg";

export interface EmeraldSlotsStageProps extends EmeraldSlotsVisualProps {
  useFallback: boolean;
  onFallbackRequired: (reason: Exclude<FallbackReason, null>) => void;
  onGpuStats?: (textures: number, tickers: number) => void;
}

export function EmeraldSlotsStage({
  useFallback,
  onFallbackRequired,
  onGpuStats,
  ...props
}: EmeraldSlotsStageProps) {
  if (useFallback) {
    return <EmeraldSlotsSvg {...props} />;
  }
  return <EmeraldSlotsPixi {...props} onFallbackRequired={onFallbackRequired} onGpuStats={onGpuStats} />;
}
