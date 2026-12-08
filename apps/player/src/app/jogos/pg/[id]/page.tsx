import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PG_SOFT_GAMES } from "@/config/pgsoft-games";
import { PgSoftGameFrame } from "@/components/pgsoft/PgSoftGameFrame";

interface PgSoftGamePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: PgSoftGamePageProps): Promise<Metadata> {
  const { id } = await params;
  const game = PG_SOFT_GAMES.find((entry) => entry.gameId === id);
  return { title: game ? `${game.name} · PG Soft` : "PG Soft" };
}

export default async function PgSoftGamePage({ params }: PgSoftGamePageProps) {
  const { id } = await params;
  const game = PG_SOFT_GAMES.find((entry) => entry.gameId === id);
  if (!game) notFound();

  return (
    <main className="mx-auto max-w-6xl p-4">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h1 className="text-lg font-semibold">{game.name}</h1>
        <Link href="/jogos/pg" className="text-sm text-zinc-400 underline">
          ← todos os jogos
        </Link>
      </div>
      <PgSoftGameFrame gameCode={game.gameCode} name={game.name} />
    </main>
  );
}