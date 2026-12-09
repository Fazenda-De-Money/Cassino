"use client";

import { useSyncExternalStore } from "react";
import { GAME_RETURN_FALLBACK, resolveGameReturn } from "./game-return";

const noop = () => () => {};

/**
 * Destino canônico do botão VOLTAR dos jogos: `?from=` validado ou o catálogo oficial.
 * Lê a URL no cliente sem exigir Suspense (o servidor sempre renderiza o fallback).
 */
export function useGameReturnHref(): string {
  return useSyncExternalStore(
    noop,
    () => resolveGameReturn(new URLSearchParams(window.location.search).get("from")),
    () => GAME_RETURN_FALLBACK,
  );
}
