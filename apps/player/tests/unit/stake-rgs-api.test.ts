import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth-session", () => ({
  requirePlayerGameAccess: vi.fn(async () => ({
    ok: true,
    actor: {
      id: "usr_synth_stake_test",
      email: "player@lab.igaming.test",
      syntheticHandle: "syn_test",
      displayName: "Player Test",
      role: "PLAYER",
      status: "ACTIVE",
      sessionId: "sess_test",
    },
  })),
}));

import { GET, POST } from "@/app/api/stake-rgs/[game]/[...endpoint]/route";
import {
  ALLOWED_STAKE_GAMES,
  clearStakeRgsSessionsForTest,
} from "@/lib/server/stake-rgs-engine";

afterEach(() => {
  clearStakeRgsSessionsForTest();
});

function buildPostRequest(path: string, payload: Record<string, unknown>): NextRequest {
  return new NextRequest(`http://127.0.0.1:3002${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "127.0.0.1:3002",
      origin: "http://127.0.0.1:3002",
    },
    body: JSON.stringify(payload),
  });
}

describe("API /api/stake-rgs (pools locais do Math SDK)", () => {
  it("autentica os 4 jogos com saldo inicial padrão de 10.000", async () => {
    for (const game of ALLOWED_STAKE_GAMES) {
      const res = await POST(
        buildPostRequest(`/api/stake-rgs/${game}/wallet/authenticate`, {
          sessionID: `sess-${game}`,
        }),
        { params: Promise.resolve({ game, endpoint: ["wallet", "authenticate"] }) },
      );
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        balance: { amount: number; currency: string };
        config: { gameID: string };
      };
      expect(data.balance.amount).toBe(10_000_000_000);
      expect(data.config.gameID).toBe(game);
    }
  });

  it("executa play BASE e BONUS e end-round preservando saldo e eventos autênticos", async () => {
    const sessionID = "sess-play-test";
    const baseRes = await POST(
      buildPostRequest("/api/stake-rgs/0_0_lines/wallet/play", {
        sessionID,
        amount: 1_000_000,
        mode: "BASE",
      }),
      { params: Promise.resolve({ game: "0_0_lines", endpoint: ["wallet", "play"] }) },
    );
    expect(baseRes.status).toBe(200);
    const baseJson = (await baseRes.json()) as {
      balance: { amount: number };
      round: { amount: number; payout: number; active: boolean; state: unknown[]; mode: string };
    };
    expect(baseJson.round.mode).toBe("BASE");
    expect(baseJson.round.amount).toBe(1_000_000);
    expect(baseJson.round.active).toBe(true);
    expect(baseJson.round.state.length).toBeGreaterThan(0);
    expect(baseJson.balance.amount).toBe(
      Math.max(0, 10_000_000_000 - baseJson.round.amount + baseJson.round.payout),
    );

    const bonusRes = await POST(
      buildPostRequest("/api/stake-rgs/0_0_scatter/wallet/play", {
        sessionID,
        amount: 1_000_000,
        mode: "BONUS",
      }),
      { params: Promise.resolve({ game: "0_0_scatter", endpoint: ["wallet", "play"] }) },
    );
    expect(bonusRes.status).toBe(200);
    const bonusJson = (await bonusRes.json()) as {
      round: { amount: number; mode: string; state: unknown[] };
    };
    expect(bonusJson.round.mode).toBe("BONUS");
    expect(bonusJson.round.amount).toBe(100_000_000);
    expect(bonusJson.round.state.length).toBeGreaterThan(0);

    const endRes = await POST(
      buildPostRequest("/api/stake-rgs/0_0_lines/wallet/end-round", { sessionID }),
      { params: Promise.resolve({ game: "0_0_lines", endpoint: ["wallet", "end-round"] }) },
    );
    expect(endRes.status).toBe(200);

    const balRes = await GET(
      new NextRequest(`http://127.0.0.1:3002/api/stake-rgs/0_0_lines/wallet/balance?sessionID=${sessionID}`),
      { params: Promise.resolve({ game: "0_0_lines", endpoint: ["wallet", "balance"] }) },
    );
    expect(balRes.status).toBe(200);
    const balJson = (await balRes.json()) as { balance: { amount: number } };
    expect(balJson.balance.amount).toBe(baseJson.balance.amount);
  });

  it("retorna 404 para jogo ou endpoint fora da allowlist", async () => {
    const badGame = await POST(
      buildPostRequest("/api/stake-rgs/invalid_game/wallet/authenticate", {}),
      { params: Promise.resolve({ game: "invalid_game", endpoint: ["wallet", "authenticate"] }) },
    );
    expect(badGame.status).toBe(404);

    const badEndpoint = await POST(
      buildPostRequest("/api/stake-rgs/0_0_lines/wallet/unknown", {}),
      { params: Promise.resolve({ game: "0_0_lines", endpoint: ["wallet", "unknown"] }) },
    );
    expect(badEndpoint.status).toBe(404);
  });
});
