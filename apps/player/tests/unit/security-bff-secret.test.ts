import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { resolvePlayerInternalBffSecret } from "@/lib/server/config";

describe("Segredo BFF fail-closed (AUDIT-A-HIGH-011)", () => {
  const originalSecret = process.env.PAM_INTERNAL_BFF_SECRET;
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.PAM_INTERNAL_BFF_SECRET = originalSecret;
    vi.stubEnv("NODE_ENV", originalEnv ?? "test");
  });

  it("falha fechado (retorna null) quando PAM_INTERNAL_BFF_SECRET está ausente em development ou production", () => {
    delete process.env.PAM_INTERNAL_BFF_SECRET;
    vi.stubEnv("NODE_ENV", "development");
    expect(resolvePlayerInternalBffSecret()).toBeNull();

    vi.stubEnv("NODE_ENV", "production");
    expect(resolvePlayerInternalBffSecret()).toBeNull();
  });

  it("aceita PAM_INTERNAL_BFF_SECRET explícito e nunca retorna fallback estático hardcoded", () => {
    process.env.PAM_INTERNAL_BFF_SECRET = "explicit-strong-bff-secret-at-least-32-bytes";
    vi.stubEnv("NODE_ENV", "production");
    expect(resolvePlayerInternalBffSecret()).toBe("explicit-strong-bff-secret-at-least-32-bytes");
  });
});
