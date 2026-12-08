import type { Metadata } from "next";
import Link from "next/link";
import { PG_SOFT_GAMES } from "@/config/pgsoft-games";

export const metadata: Metadata = {
  title: "PG Soft · Esmeralda Bet",
  description:
    "Os 10 títulos PG Soft originais em H5 (gráficos, sons e mascotes da fornecedora), jogáveis no player.",
};

export default function PgSoftGamesPage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-xl font-semibold">PG Soft — títulos originais</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Builds H5 da fornecedora, servidos pelo serviço <code>pgsoft-h5</code> (:3005) e embutidos
        aqui em iframe.
      </p>
      <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {PG_SOFT_GAMES.map((game) => (
          <li key={game.gameId}>
            <Link
              href={`/jogos/pg/${game.gameId}`}
              className="block overflow-hidden rounded-md border border-zinc-800 bg-zinc-900 transition-colors hover:border-amber-500"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/art/pg/${game.gameId}.jpg`}
                alt={game.name}
                className="aspect-square w-full object-cover"
              />
              <span className="block p-2 text-sm">{game.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}