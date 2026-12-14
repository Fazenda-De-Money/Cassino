import type { NextRequest } from "next/server";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { PG_SOFT_GAMES } from "@/config/pgsoft-games";

// Hostname e não IP: o shell H5 distorce hosts numéricos (127.0.0.1 vira
// 7.0.0.1) ao montar as URLs de `or`/`api`.
const PG_SOFT_H5_URL = process.env.PG_SOFT_H5_URL ?? "http://localhost";
const PG_SOFT_AGENT_TOKEN = process.env.PG_SOFT_AGENT_TOKEN ?? "demo-token";
const PG_SOFT_SECRET_KEY = process.env.PG_SOFT_SECRET_KEY ?? "demo-secret";
const PG_SOFT_LAUNCH_BALANCE = Number(process.env.PG_SOFT_LAUNCH_BALANCE ?? "1000");

/**
 * Liga a sessão do PAM ao usuário do serviço `pgsoft-h5` e devolve a
 * `launch_url` do build H5 original (com token de sessão do jogo).
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { gameCode?: unknown } | null;
  const gameCode = typeof body?.gameCode === "string" ? body.gameCode : "";
  const game = PG_SOFT_GAMES.find((entry) => entry.gameCode === gameCode);
  if (!game) {
    return Response.json({ error: "JOGO_DESCONHECIDO" }, { status: 404 });
  }

  const auth = await requireAuthenticatedPlayer(req);
  const userCode = auth.ok ? auth.actor.id : "visitante-pgsoft";

  const upstream = (await fetch(`${PG_SOFT_H5_URL}/api/v1/game_launch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agentToken: PG_SOFT_AGENT_TOKEN,
      secretKey: PG_SOFT_SECRET_KEY,
      user_code: userCode,
      game_type: "slot",
      provider_code: "pg",
      game_code: game.gameCode,
      user_balance: PG_SOFT_LAUNCH_BALANCE,
    }),
  }).then((response) => response.json()).catch(() => null)) as
    | { status?: number; message?: string; launch_url?: string; user_balance?: number }
    | null;

  if (!upstream || upstream.status !== 1 || !upstream.launch_url) {
    return Response.json(
      { error: upstream?.message ?? "SERVICO_PGSOFT_INDISPONIVEL" },
      { status: 502 },
    );
  }

  // O build H5 usa `or`/`api` como base absoluta dos bundles. Apontando pro
  // `m.pgsoft.com` a tabela de strings quebra; sem os params o shell cai em
  // caminho relativo e trava a guia inteira; apontando pro NOSSO host o loader
  // anda (medido: a página responde em ~0,2 s em vez de congelar).
  const pgSoftHost = new URL(PG_SOFT_H5_URL).host;
  const launchUrl = upstream.launch_url
    .replace("https://m.pgsoft.com", PG_SOFT_H5_URL)
    .replace(/&or=[^&]*/, `&or=${pgSoftHost}`)
    .replace(/&api=[^&]*/, `&api=${pgSoftHost}`);

  return Response.json({
    gameId: game.gameId,
    launchUrl,
    userCode,
    userBalance: upstream.user_balance,
  });
}