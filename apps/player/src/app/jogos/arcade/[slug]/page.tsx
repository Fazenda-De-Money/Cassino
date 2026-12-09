import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArcadeGameFrame } from "@/components/arcade/ArcadeGameFrame";
import { ARCADE_GAMES, findArcadeGameBySlug } from "@/config/arcade-games";

export function generateStaticParams() {
  return ARCADE_GAMES.map((game) => ({ slug: game.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const game = findArcadeGameBySlug(slug);
  if (!game) {
    return { title: "Jogo não encontrado · Esmeralda Bet" };
  }
  return {
    title: `${game.title} · Esmeralda Bet`,
    description: `${game.title} (${game.categoryLabel}) em créditos demonstrativos FCRED na Esmeralda Bet.`,
  };
}

export default async function ArcadeGamePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const game = findArcadeGameBySlug(slug);
  if (!game) {
    notFound();
  }
  return <ArcadeGameFrame game={game} />;
}
