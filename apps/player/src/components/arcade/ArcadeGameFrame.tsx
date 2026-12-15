"use client";

import { ArrowLeft, Maximize2, Minimize2, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { ArcadeGameSpec } from "@/config/arcade-games";
import {
  GameLiveFeedOverlay,
  GamePlayersBadge,
} from "@/components/game-social/GameLiveFeedOverlay";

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
  const [expandedDesktop, setExpandedDesktop] = useState(false);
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
    <div className="flex h-dvh w-full flex-col bg-[#121212] text-[#F2EDE7]">
      <header className="flex min-h-12 shrink-0 items-center justify-between border-b border-[#34383E] bg-[#1C1E21] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href={returnHref}
            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#34383E] bg-[#25282C] px-2.5 text-xs font-semibold text-[#F2EDE7] transition-colors hover:border-[#B88245] hover:text-[#E4B779]"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Jogos</span>
          </Link>
          <h1 className="truncate text-sm font-bold tracking-tight text-[#F2EDE7]">{game.title}</h1>
          <span className="hidden rounded-full border border-[#B88245]/45 bg-[#B88245]/15 px-2 py-0.5 text-[11px] font-semibold text-[#E4B779] sm:inline-block">
            {game.categoryLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <GamePlayersBadge gameKey={game.slug} />
          <button
            type="button"
            onClick={() => setExpandedDesktop((prev) => !prev)}
            className="hidden min-h-10 items-center gap-1.5 rounded-lg border border-[#34383E] bg-[#25282C] px-2.5 text-xs font-semibold text-[#B8B8B8] transition-colors hover:border-[#B88245] hover:text-[#F2EDE7] sm:inline-flex"
            aria-label={expandedDesktop ? "Usar formato celular" : "Expandir tela"}
          >
            {expandedDesktop ? (
              <Minimize2 aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            <span>{expandedDesktop ? "Celular" : "Expandir"}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setReloadState((prev) => ({
                count: prev.count + 1,
                sessionId: createSessionId(game.slug),
              }))
            }
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#34383E] bg-[#25282C] px-2.5 text-xs font-semibold text-[#B8B8B8] transition-colors hover:border-[#B88245] hover:text-[#F2EDE7]"
            aria-label={`Reiniciar ${game.title}`}
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reiniciar</span>
          </button>
        </div>
      </header>

      <main className="relative flex flex-1 justify-center overflow-hidden bg-[#121212]">
        <div
          className={`relative h-full w-full overflow-hidden bg-[#121212] ${
            expandedDesktop ? "" : "max-w-[460px] sm:border-x sm:border-[#34383E] sm:shadow-[0_0_40px_rgba(0,0,0,0.65)]"
          }`}
        >
          {iframeSrc ? (
            <iframe
              key={`${game.slug}-${reloadState.count}`}
              src={iframeSrc}
              title={game.title}
              allow="autoplay; fullscreen"
              className="h-full w-full border-0 bg-[#121212]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-[#B8B8B8]">
              Carregando {game.title}...
            </div>
          )}
          <GameLiveFeedOverlay gameKey={game.slug} />
        </div>
      </main>
    </div>
  );
}
