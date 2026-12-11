"use client";

import { ArrowLeft, Ban } from "lucide-react";
import Link from "next/link";
import type { ArcadeGameSpec } from "@/config/arcade-games";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";

/**
 * Painel honesto para títulos arcade cuja distribuição externa depende de validação de licença
 * e build de terceiros (INT-MED-05). Nunca monta iframe apontando para /arcade/<slug> inexistente.
 */
export function ArcadeGameFrame({ game }: { game: ArcadeGameSpec }) {
  const returnHref = useGameReturnHref();

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[#0b1411] text-[#f5f7f4]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#1c3228] bg-[#101c18] px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={returnHref}
            data-testid="arcade-back-link"
            aria-label="Voltar ao catálogo"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#244335] bg-[#162721] px-3 text-xs font-semibold text-[#f5f7f4] transition-colors hover:border-[#10c27a] hover:text-[#10c27a]"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Voltar</span>
          </Link>
          <h1 className="truncate text-sm font-bold tracking-tight text-[#f5f7f4]">{game.title}</h1>
          <span className="hidden rounded-full border border-[#d9b56a]/40 bg-[#d9b56a]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#e9cb88] sm:inline-block">
            Indisponível · Licença pendente
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <section
          aria-labelledby="arcade-unavailable-title"
          data-testid="arcade-unavailable-panel"
          className="w-full max-w-lg rounded-2xl border border-[#244335] bg-[#101c18] p-6 shadow-xl"
        >
          <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#d9b56a]/30 bg-[#d9b56a]/10 text-[#e9cb88]">
            <Ban aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 id="arcade-unavailable-title" className="text-lg font-bold text-[#f5f7f4]">
            Título indisponível nesta homologação
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#b7c8bf]">
            O módulo <strong className="text-[#f5f7f4]">{game.title}</strong> ({game.categoryLabel}) depende de
            pacote de terceiros cuja licença de distribuição não foi validada para esta entrega. Nenhum script
            externo foi carregado.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href={returnHref}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#10c27a] px-4 text-sm font-bold text-[#052318] transition-colors hover:bg-[#19d68a]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Explorar demonstrações disponíveis</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
