"use client";

import { ArrowLeft, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { ArcadeGameSpec } from "@/config/arcade-games";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";

function createSessionId(slug: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${slug}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${slug}-${Date.now().toString(36)}`;
}

const subscribeNoop = () => () => {};
const getClientHost = () => (typeof window !== "undefined" ? window.location.host : "");
const getServerHost = () => "";

export function ArcadeGameFrame({ game }: { game: ArcadeGameSpec }) {
  const returnHref = useGameReturnHref();
  const [reloadState, setReloadState] = useState(() => ({
    count: 0,
    sessionId: createSessionId(game.slug),
  }));
  const host = useSyncExternalStore(subscribeNoop, getClientHost, getServerHost);

  const iframeSrc = useMemo(() => {
    const base = `/arcade/${game.slug}/index.html`;
    if (!host && game.mathGame) {
      return null;
    }
    if (game.mathGame) {
      const rgsUrl = encodeURIComponent(`${host}/api/stake-rgs/${game.mathGame}`);
      const sessionId = encodeURIComponent(reloadState.sessionId);
      return `${base}?rgs_url=${rgsUrl}&sessionID=${sessionId}&currency=USD&lang=en`;
    }
    if (game.queryString) {
      return `${base}?${game.queryString}`;
    }
    return base;
  }, [game.mathGame, game.queryString, game.slug, host, reloadState.sessionId]);

  return (
    <div className="flex h-dvh w-full flex-col bg-[#181a22] text-[#f7f8fa]">
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-[#363c52] bg-[#1f222e] px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={returnHref}
            data-testid="arcade-back-link"
            aria-label="Voltar ao catálogo"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#363c52] bg-[#222532] px-3 text-xs font-semibold text-[#f7f8fa] transition-colors hover:border-[#16b364] hover:text-[#16b364]"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Voltar</span>
          </Link>
          <h1 className="truncate text-sm font-bold tracking-tight text-[#f7f8fa]">{game.title}</h1>
          <span className="hidden rounded-full border border-[#16b364]/40 bg-[#16b364]/15 px-2 py-0.5 text-[11px] font-semibold text-[#16b364] sm:inline-block">
            {game.categoryLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            setReloadState((prev) => ({
              count: prev.count + 1,
              sessionId: createSessionId(game.slug),
            }))
          }
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#363c52] bg-[#222532] px-3 text-xs font-semibold text-[#b4bcd0] transition-colors hover:border-[#16b364] hover:text-[#f7f8fa]"
          aria-label={`Reiniciar ${game.title}`}
        >
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reiniciar</span>
        </button>
      </header>

      <main className="relative flex-1 overflow-hidden bg-[#181a22]">
        {iframeSrc ? (
          <iframe
            key={`${game.slug}-${reloadState.count}`}
            src={iframeSrc}
            title={game.title}
            allow="autoplay; fullscreen"
            className="h-full w-full border-0 bg-[#181a22]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-[#b4bcd0]">
            Carregando {game.title}...
          </div>
        )}
      </main>
    </div>
  );
}
