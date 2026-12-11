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
    return { title: "Jogo não encontrado · NobreBet" };
  }
  return {
    title: `${game.title} · NobreBet`,
    description: `${game.title} (${game.categoryLabel}) em créditos demonstrativos FCRED na NobreBet.`,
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
