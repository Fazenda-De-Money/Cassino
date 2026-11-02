import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatFcredMinor, formatMinorUnitsLabel } from "@/lib/format/fcred";
import { getAuthenticatedPlayerHistory, getAuthenticatedPlayerWallet } from "@/lib/server/wallet-service";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

const ACTIVE_ACTOR = {
  id: "usr-player-1",
  email: "p1@corezero.local",
  syntheticHandle: "p1",
  displayName: "Player One",
  role: "PLAYER",
  status: "ACTIVE",
  sessionId: "sess-1",
};

describe("Experimental FCRED Wallet & History BFF", () => {
  it("formata minor units inteiros para FCRED sem ponto flutuante", () => {
    expect(formatFcredMinor(0)).toBe("0,00 FCRED");
    expect(formatFcredMinor(123456)).toBe("1.234,56 FCRED");
    expect(formatFcredMinor(99999999999999n)).toBe("999.999.999.999,99 FCRED");
    expect(formatMinorUnitsLabel(5000)).toBe("5.000 minor units");
  });

  it("bloqueia BOLA quando query userId/owner_id diverge do ator autenticado", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ actor: ACTIVE_ACTOR }), { status: 200 }),
    ) as unknown as typeof fetch;

    const req = new NextRequest("http://127.0.0.1:3002/api/wallet?owner_id=usr-outro", { method: "GET" });
    const res = await getAuthenticatedPlayerWallet(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("BOLA_DENIED");
  });

  it("preserva estado UNAVAILABLE e wallet null sem fabricar saldo zero", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ actor: ACTIVE_ACTOR }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            credits: 9999, // fonte local do backoffice que NÃO deve substituir FCRED
            financialCore: {
              status: "UNAVAILABLE",
              dataOrigin: "UNAVAILABLE",
              wallet: null,
              walletProvisioned: false,
              detail: "Financial Core offline",
              errorCode: "DISCONNECTED",
            },
          }),
          { status: 200 },
        ),
      ) as unknown as typeof fetch;

    const req = new NextRequest("http://127.0.0.1:3002/api/wallet", { method: "GET" });
    const res = await getAuthenticatedPlayerWallet(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("UNAVAILABLE");
    expect(body.wallet).toBeNull();
    expect(body.credits).toBeUndefined();
  });

  it("rejeita resposta financeira com owner_id de terceiro e suporta paginação por cursor", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ actor: ACTIVE_ACTOR }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            financialCore: {
              status: "CONNECTED",
              dataOrigin: "LIVE_FINANCIAL_CORE",
              wallet: {
                id: "w-1",
                account_id: "a-1",
                owner_id: "usr-invasor",
                currency: "FCRED",
                available_balance: 1000,
                reserved_balance: 0,
                posted_balance: 1000,
                status: "ACTIVE",
                updated_at: "2026-12-03T18:00:00Z",
              },
              detail: "ok",
            },
          }),
          { status: 200 },
        ),
      ) as unknown as typeof fetch;

    const mismatch = await getAuthenticatedPlayerWallet(new NextRequest("http://127.0.0.1:3002/api/wallet"));
    expect(mismatch.status).toBe(403);

    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ actor: ACTIVE_ACTOR }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            financialCore: {
              status: "CONNECTED",
              dataOrigin: "LIVE_FINANCIAL_CORE",
              walletId: "w-1",
              walletProvisioned: true,
              items: [],
              nextCursor: 42,
              hasMore: true,
              detail: "ok",
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ rounds: [] }), { status: 200 })) as unknown as typeof fetch;

    const hist = await getAuthenticatedPlayerHistory(
      new NextRequest("http://127.0.0.1:3002/api/history?cursor=10&limit=10"),
    );
    expect(hist.status).toBe(200);
    const body = await hist.json();
    expect(body.ledger.nextCursor).toBe(42);
    expect(body.ledger.hasMore).toBe(true);
  });
});
