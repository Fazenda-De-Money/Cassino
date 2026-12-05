"use client";

import {
  useConsumerRuntime,
  type FallbackReason,
  type PresentationControllerState,
  type UseConsumerRuntimeOptions,
} from "./sdk-bridge/use-consumer-runtime";

export type { FallbackReason, PresentationControllerState };
export type UsePresentationControllerOptions = UseConsumerRuntimeOptions;

/**
 * Controlador de apresentação unificado sobre o runtime canônico do Consumer SDK (06D).
 * Elimina a máquina de estados e dispatcher duplicados da missão 05D.
 */
export function usePresentationController(options: UsePresentationControllerOptions) {
  return useConsumerRuntime(options);
}
