// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AviadorEsmeraldaGame } from "@/components/aviador-esmeralda/AviadorEsmeraldaGame";

const ROUND = "avi-0b4c1a52-7f3e-4d2a-9c11-5e6f7a8b9c0d";
const originalFetch = globalThis.fetch;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function view(overrides: Record<string, unknown> = {}) {
  return {
    roundId: ROUND,
    state: "IN_FLIGHT",
    stakeMinor: 1000,
    payoutMinor: 0,
    curve: "exp_v1",
    growthPerMs: 0.00012,
    minCashoutX100: 101,
    startedAtUnixMs: Date.now(),
    serverNowUnixMs: Date.now(),
    elapsedMs: 0,
    currentX100: 100,
    autoCashoutX100: null,
    resolution: null,
    cashoutX100: null,
    resolvedAtMs: null,
    crashX100: null,
    crashAtMs: null,
    fairness: { modelVersion: "v1.0.0", serverSeedHash: "a".repeat(64), clientSeed: "cs", nonce: 1, outcomeIntegrityHash: null },
    ...overrides,
  };
}

const STATE = {
  limits: { minStakeMinor: 100, maxStakeMinor: 100_000_000, minCashoutX100: 101, maxCashoutX100: 960_000 },
  seed: { serverSeedHash: "a".repeat(64), clientSeed: "cs" },
  activeRound: null,
};

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("Aviador Esmeralda — tela do jogo", () => {
  it("pede login quando o PAM não reconhece a sessão", async () => {
    globalThis.fetch = vi.fn(async () => json(401, { error: { code: "UNAUTHENTICATED", message: "Sessão ausente." } })) as typeof fetch;
    render(<AviadorEsmeraldaGame />);
    const link = await screen.findByRole("link", { name: /entrar/i });
    expect(link.getAttribute("href")).toBe("/login?next=%2Fjogos%2Faviador-esmeralda");
    expect(screen.getByText(/créditos fictícios FCRED/i)).toBeTruthy();
  });

  it("decola pelo BFF, acompanha o voo e mostra o fim do voo com saldo do Financial Core", async () => {
    let balance = 97_250;
    const bodies: unknown[] = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/aviador/state") return json(200, STATE);
      if (url === "/api/wallet") return json(200, { walletProvisioned: true, wallet: { available_balance: balance } });
      if (url === "/api/aviador/rounds" && init?.method === "POST") {
        bodies.push(JSON.parse(String(init.body)));
        balance -= 1000;
        return json(200, { round: view() });
      }
      if (url.startsWith(`/api/aviador/rounds/${ROUND}?wait_ms=`)) {
        return json(200, {
          round: view({
            state: "SETTLED",
            resolution: "CRASHED",
            crashX100: 187,
            crashAtMs: 5222,
            resolvedAtMs: 5222,
            currentX100: 187,
          }),
        });
      }
      return json(404, { error: { code: "NOT_FOUND", message: url } });
    }) as typeof fetch;

    render(<AviadorEsmeraldaGame />);
    await waitFor(() => expect(screen.getByTestId("aviador-balance").textContent).toBe("972,50 FCRED"));

    const main = screen.getByTestId("aviador-main-btn");
    expect(main.textContent).toContain("Apostar");
    fireEvent.click(main);

    await waitFor(() => expect(screen.getByTestId("aviador-announcement").textContent).toContain("Fim do voo a 1,87×"));
    expect(screen.getByTestId("aviador-multiplier").textContent).toBe("1,87×");
    await waitFor(() => expect(screen.getByTestId("aviador-balance").textContent).toBe("962,50 FCRED"));
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ stakeMinor: 1000, autoCashoutX100: null });
    expect(String((bodies[0] as { requestId: string }).requestId)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("envia o alvo do modo Auto e abre ajustes com regras e justiça comprovável", async () => {
    const bodies: unknown[] = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/aviador/state") return json(200, STATE);
      if (url === "/api/wallet") return json(200, { walletProvisioned: true, wallet: { available_balance: 50_000 } });
      if (url === "/api/aviador/rounds") {
        bodies.push(JSON.parse(String(init?.body)));
        return json(422, { error: { code: "SALDO_INSUFICIENTE", message: "Saldo FCRED insuficiente para esta aposta." } });
      }
      return json(404, {});
    }) as typeof fetch;

    render(<AviadorEsmeraldaGame />);
    await screen.findByTestId("aviador-balance");
    fireEvent.click(screen.getByRole("button", { name: /auto/i }));
    fireEvent.click(screen.getByRole("button", { name: /aumentar alvo/i }));
    expect(screen.getByTestId("aviador-auto-target").textContent).toBe("2,50×");
    await waitFor(() => expect(screen.getByTestId("aviador-main-btn").hasAttribute("disabled")).toBe(false));
    fireEvent.click(screen.getByTestId("aviador-main-btn"));
    expect((await screen.findByTestId("aviador-error")).textContent).toContain("Saldo FCRED insuficiente");
    expect(bodies[0]).toMatchObject({ autoCashoutX100: 250 });

    fireEvent.click(screen.getByTestId("aviador-settings-btn"));
    const sheet = screen.getByTestId("aviador-settings");
    expect(sheet.textContent).toContain("Justiça comprovável");
    expect(sheet.textContent).toContain("Não há apostas automáticas em sequência");
    expect(screen.getByTestId("aviador-seed-hash").textContent).toBe("a".repeat(64));
  });
});
