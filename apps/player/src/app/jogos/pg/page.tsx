import type { Metadata } from "next";
import Link from "next/link";
import { PG_SOFT_GAMES } from "@/config/pgsoft-games";

export const metadata: Metadata = {
  title: "Títulos Externos (Indisponíveis) · Esmeralda Bet",
  description: "Catálogo de integração externa desativado por quarentena de segurança na homologação.",
};

export default function PgSoftGamesPage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Integrações externas — Indisponíveis</h1>
        <Link href="/" className="text-sm text-zinc-400 underline">
          ← voltar para a galeria principal
        </Link>
      </div>
      <p className="mt-2 rounded-md border border-amber-800/70 bg-amber-950/40 p-3 text-sm text-amber-100">
        Os 10 títulos externos associados ao serviço <code>pgsoft-h5</code> estão em quarentena de segurança
        e permanecem desativados na homologação.
      </p>
      <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {PG_SOFT_GAMES.map((game) => (
          <li
            key={game.gameId}
            aria-disabled="true"
            className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-900/60 p-3 opacity-75"
          >
            <span className="block text-sm font-medium text-zinc-200">{game.name}</span>
            <span className="mt-1 inline-block rounded bg-amber-900/50 px-2 py-0.5 text-xs text-amber-200">
              Indisponível (Quarentena)
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
