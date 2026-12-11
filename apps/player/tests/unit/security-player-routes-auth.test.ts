import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { POST as postArcade } from "@/app/api/play/arcade/route";
import { POST as postRound } from "@/app/api/play/round/route";
import { GET as getStake, POST as postStake } from "@/app/api/stake-rgs/[game]/[...endpoint]/route";
import { GET as getSimulations } from "@/app/api/simulations/route";
import { GET as getPocSession } from "@/app/api/poc-13d1/session/route";
import { POST as postPocRound } from "@/app/api/poc-13d1/demo-round/route";
import { GET as getLabCatalog } from "@/app/api/game-lab-13d2/catalog/route";
import { POST as postLabRound } from "@/app/api/game-lab-13d2/demo-round/route";
import {
  ArcadeValidationError,
  cashoutMinesRound,
  pickMinesTile,
  startMinesRound,
} from "@/lib/server/arcade-round-engine";

function postReq(
  path: string,
  body: unknown,
  opts: { withValidOrigin?: boolean; fetchSite?: string; csrfToken?: string } = {},
): NextRequest {
  const { withValidOrigin = true, fetchSite, csrfToken } = opts;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    host: "127.0.0.1:3002",
  };
  if (withValidOrigin) {
    headers.origin = "http://127.0.0.1:3002";
  }
  if (fetchSite) {
    headers["sec-fetch-site"] = fetchSite;
  }
  if (csrfToken !== undefined) {
    headers["x-csrf-token"] = csrfToken;
    headers.cookie = `cz_player_csrf=${csrfToken}`;
  }
  return new NextRequest(`http://127.0.0.1:3002${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("Bloqueio Auth/CSRF nas rotas de jogos e labs do Player (AUDIT-A-HIGH-001/009)", () => {
  it("rejeita POST sem Origin/Referer ou Sec-Fetch-Site cruzado com 403 CSRF_ORIGIN_MISMATCH", async () => {
    const resArcade = await postArcade(postReq("/api/play/arcade", { action: "wheel_spin", stakeMinor: 100, risk: "CLASSIC" }, { withValidOrigin: false }));
    expect(resArcade.status).toBe(403);

    const resCrossSite = await postRound(postReq("/api/play/round", { modelId: "dice", mode: "CLASSIC", stakeMinor: 100 }, { fetchSite: "cross-site", csrfToken: "tok-123" }));
    expect(resCrossSite.status).toBe(403);

    const resRound = await postRound(postReq("/api/play/round", { modelId: "dice", mode: "CLASSIC", stakeMinor: 100 }, { withValidOrigin: false }));
    expect(resRound.status).toBe(403);

    const resStake = await postStake(postReq("/api/stake-rgs/0_0_lines/wallet/authenticate", {}, { withValidOrigin: false }), {
      params: Promise.resolve({ game: "0_0_lines", endpoint: ["wallet", "authenticate"] }),
    });
    expect(resStake.status).toBe(403);

    const resPoc = await postPocRound(postReq("/api/poc-13d1/demo-round", {}, { withValidOrigin: false }));
    expect(resPoc.status).toBe(403);

    const resLab = await postLabRound(postReq("/api/game-lab-13d2/demo-round", {}, { withValidOrigin: false }));
    expect(resLab.status).toBe(403);
  });

  it("exige double-submit CSRF (cz_player_csrf + x-csrf-token) além de Origin válido", async () => {
    const resNoCsrf = await postArcade(postReq("/api/play/arcade", { action: "wheel_spin", stakeMinor: 100, risk: "CLASSIC" }));
    expect(resNoCsrf.status).toBe(403);
    expect(await resNoCsrf.text()).toContain("CSRF_TOKEN_INVALIDO");

    const mismatchReq = new NextRequest("http://127.0.0.1:3002/api/play/round", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        host: "127.0.0.1:3002",
        origin: "http://127.0.0.1:3002",
        cookie: "cz_player_csrf=cookie-abc",
        "x-csrf-token": "header-xyz",
      },
      body: JSON.stringify({ modelId: "dice", mode: "CLASSIC", stakeMinor: 100 }),
    });
    const resMismatch = await postRound(mismatchReq);
    expect(resMismatch.status).toBe(403);
    expect(await resMismatch.text()).toContain("CSRF_TOKEN_INVALIDO");
  });

  it("rejeita requisições autenticáveis sem sessão com status >= 401 mesmo com Origin e double-submit CSRF válidos", async () => {
    const resArcade = await postArcade(postReq("/api/play/arcade", { action: "wheel_spin", stakeMinor: 100, risk: "CLASSIC" }, { csrfToken: "tok-1" }));
    expect(resArcade.status).toBeGreaterThanOrEqual(401);

    const resRound = await postRound(postReq("/api/play/round", { modelId: "dice", mode: "CLASSIC", stakeMinor: 100 }, { csrfToken: "tok-1" }));
    expect(resRound.status).toBeGreaterThanOrEqual(401);

    const resStakeGet = await getStake(
      new NextRequest("http://127.0.0.1:3002/api/stake-rgs/0_0_lines/wallet/balance?sessionID=test", {
        headers: { host: "127.0.0.1:3002" },
      }),
      { params: Promise.resolve({ game: "0_0_lines", endpoint: ["wallet", "balance"] }) },
    );
    expect(resStakeGet.status).toBeGreaterThanOrEqual(401);

    const resSim = await getSimulations(new NextRequest("http://127.0.0.1:3002/api/simulations"));
    expect(resSim.status).toBeGreaterThanOrEqual(401);

    const resPoc = await getPocSession(new NextRequest("http://127.0.0.1:3002/api/poc-13d1/session"));
    expect(resPoc.status).toBeGreaterThanOrEqual(401);

    const resLab = await getLabCatalog(new NextRequest("http://127.0.0.1:3002/api/game-lab-13d2/catalog"));
    expect(resLab.status).toBeGreaterThanOrEqual(401);
  });

  it("isola sessões de Mines por ownerId (bloqueia IDOR cross-actor com 403 e exige ator autenticado)", () => {
    expect(() => startMinesRound({ ownerId: "   ", stakeMinor: 100, mineCount: 3 })).toThrowError(ArcadeValidationError);

    const started = startMinesRound({ ownerId: "player-a", stakeMinor: 500, mineCount: 1 });

    let blockedPickErr: unknown = null;
    try {
      pickMinesTile({ ownerId: "player-b", gameId: started.gameId, tileIndex: 0 });
    } catch (err) {
      blockedPickErr = err;
    }
    expect(blockedPickErr).toBeInstanceOf(ArcadeValidationError);
    expect((blockedPickErr as ArcadeValidationError).status).toBe(403);

    let blockedCashoutErr: unknown = null;
    try {
      cashoutMinesRound({ ownerId: "player-b", gameId: started.gameId });
    } catch (err) {
      blockedCashoutErr = err;
    }
    expect(blockedCashoutErr).toBeInstanceOf(ArcadeValidationError);
    expect((blockedCashoutErr as ArcadeValidationError).status).toBe(403);

    const ownPick = pickMinesTile({ ownerId: "player-a", gameId: started.gameId, tileIndex: 0 });
    expect(["safe", "exploded", "cleared"]).toContain(ownPick.status);
  });
});
