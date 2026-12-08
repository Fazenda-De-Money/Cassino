export interface PgSoftGame {
  /** Slug usado pela API pgsoft-h5 (ex.: `fortune-tiger`). */
  gameCode: string;
  /** Id da pasta do build H5 no serviço (ex.: `126`). */
  gameId: string;
  /** Nome de exibição. */
  name: string;
}

/**
 * Os 10 títulos PG Soft crackeados servidos pelo `services/pgsoft-h5`
 * (builds H5 originais: gráficos, sons e mascotes da fornecedora).
 */
export const PG_SOFT_GAMES: readonly PgSoftGame[] = [
  { gameCode: "fortune-tiger", gameId: "126", name: "Fortune Tiger" },
  { gameCode: "fortune-ox", gameId: "98", name: "Fortune Ox" },
  { gameCode: "fortune-mouse", gameId: "68", name: "Fortune Mouse" },
  { gameCode: "fortune-dragon", gameId: "1695365", name: "Fortune Dragon" },
  { gameCode: "fortune-rabbit", gameId: "1543462", name: "Fortune Rabbit" },
  { gameCode: "double-fortune", gameId: "48", name: "Double Fortune" },
  { gameCode: "bikini-paradise", gameId: "69", name: "Bikini Paradise" },
  { gameCode: "jungle-delight", gameId: "40", name: "Jungle Delight" },
  { gameCode: "ganesha-gold", gameId: "42", name: "Ganesha Gold" },
  { gameCode: "dragon-tiger-luck", gameId: "63", name: "Dragon Tiger Luck" },
];