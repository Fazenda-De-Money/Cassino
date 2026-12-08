import type { EmeraldModelCardItem } from "@/components/catalog/EmeraldModelCard";

export interface EngineGameEntry extends EmeraldModelCardItem {
  href: `/jogos/${string}`;
}

const AVIADOR_COVER = "/art/catalog/aviador-esmeralda";

/**
 * Jogos que apostam de verdade no Game Engine Go (:8081): sorteio provably fair HMAC-SHA256, relógio e
 * decisão no servidor, reserva e liquidação no Financial Core. Entram no catálogo unificado
 * (`product-catalog.ts`) antes das demos visuais isoladas e dos modelos V1.
 */
export const ENGINE_GAMES: readonly EngineGameEntry[] = [
  {
    id: "aviador-esmeralda",
    title: "Aviador Esmeralda",
    categoryLabel: "Crash",
    href: "/jogos/aviador-esmeralda",
    imageSrc: `${AVIADOR_COVER}/480.webp`,
    avifSrcSet: "",
    webpSrcSet: `${AVIADOR_COVER}/240.webp 240w, ${AVIADOR_COVER}/480.webp 480w, ${AVIADOR_COVER}/768.webp 768w`,
    imageAlt: "Capa do Aviador Esmeralda: avião verde e dourado sobre nuvens noturnas, com o logo Esmeralda Bet",
    searchKeywords: "Aviador Esmeralda crash aviao aviaozinho cash-out multiplicador voo game engine provably fair",
    availability: "available",
    embeddedTitle: true,
    coverWidth: 480,
    coverHeight: 600,
  },
];

export const ENGINE_GAME_IDS: ReadonlySet<string> = new Set(ENGINE_GAMES.map((game) => game.id));
