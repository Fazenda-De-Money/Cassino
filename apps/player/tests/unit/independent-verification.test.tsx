// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MathVerificationPanel } from "@/components/verification/MathVerificationPanel";

afterEach(() => {
  cleanup();
});
import {
  canVerifyPostRotation,
  sanitizeVerificationEvidence,
  serializeVerificationEvidenceCsv,
} from "@/lib/verification/export";

describe("Independent Math Verification (Commit-Reveal & Sanitized Export)", () => {
  it("bloqueia verificação enquanto rodada estiver ativa (RESERVED / CREATED)", () => {
    expect(canVerifyPostRotation("RESERVED")).toBe(false);
    expect(canVerifyPostRotation("CREATED")).toBe(false);
    expect(canVerifyPostRotation("SETTLED")).toBe(true);
    expect(canVerifyPostRotation("CANCELLED")).toBe(true);
  });

  it("remove campos sensíveis não permitidos na exportação JSON/CSV", () => {
    const tainted = {
      round_id: "r1",
      session_id: "s1",
      player_id: "p1",
      model_id: "coinflip",
      model_version: "v1.0.0",
      model_spec_digest: "aa".repeat(32),
      state: "SETTLED" as const,
      stake: 100,
      payout: 196,
      bet_params: { choice: "CARA" },
      server_seed_hash: "bb".repeat(32),
      client_seed: "c1",
      nonce: 1,
      server_seed_hex: "should-never-leak",
      active_server_seed: "should-never-leak",
      created_at_utc: "2026-12-03T00:00:00Z",
      updated_at_utc: "2026-12-03T00:00:01Z",
    };
    const json = JSON.stringify(sanitizeVerificationEvidence(tainted));
    expect(json).not.toContain("should-never-leak");
    const csv = serializeVerificationEvidenceCsv(tainted);
    expect(csv).toContain("r1");
    expect(csv).not.toContain("should-never-leak");
  });

  it("renderiza painel de verificação com campos commit-reveal e botões de exportação", () => {
    render(<MathVerificationPanel />);
    expect(screen.getByText(/Verificação Matemática Independente/i)).toBeTruthy();
    expect(screen.getByText(/Exportar evidência JSON/i)).toBeTruthy();
    expect(screen.getByText(/Verificar compromisso/i)).toBeTruthy();
  });

  it("exibe bloqueio explícito STRIP_SECRETS e oculta envio quando rodada está RESERVED", () => {
    render(
      <MathVerificationPanel
        initialRound={{
          round_id: "rnd-reserved-01",
          session_id: "sess-1",
          player_id: "p1",
          model_id: "coinflip",
          model_version: "v1.0.0",
          model_spec_digest: "aa".repeat(32),
          state: "RESERVED",
          stake: 100,
          payout: 0,
          bet_params: { choice: "CARA" },
          server_seed_hash: "bb".repeat(32),
          client_seed: "c1",
          nonce: 2,
          created_at_utc: "2026-12-03T00:00:00Z",
          updated_at_utc: "2026-12-03T00:00:00Z",
        }}
      />,
    );
    expect(screen.getByText(/Semente de servidor ainda protegida/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Verificar compromisso/i })).toBeNull();
  });
});
