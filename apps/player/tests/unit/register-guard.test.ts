import { describe, expect, it } from "vitest";

import {
  REGISTER_MAX_PER_IP_PER_HOUR,
  registerGuardError,
  registerRateLimited,
} from "@/lib/server/register-guard";

const humano = { website: "", elapsedMs: 5000, notRobot: true };

describe("register-guard (anti-bot do cadastro)", () => {
  it("deixa passar o humano que preencheu tudo", () => {
    expect(registerGuardError(humano)).toBeNull();
  });

  it("rejeita honeypot preenchido", () => {
    expect(registerGuardError({ ...humano, website: "https://spam.example" })).toMatch(/robô/);
  });

  it("rejeita formulário submetido rápido demais", () => {
    expect(registerGuardError({ ...humano, elapsedMs: 900 })).not.toBeNull();
    expect(registerGuardError({ ...humano, elapsedMs: undefined })).not.toBeNull();
  });

  it("exige o não-sou-um-robô marcado", () => {
    expect(registerGuardError({ ...humano, notRobot: false })).toMatch(/Não sou um robô/);
  });

  it("limita cadastros por IP e deixa a hora passar", () => {
    const ip = "ip-do-teste-" + Math.random().toString(36).slice(2);
    for (let i = 0; i < REGISTER_MAX_PER_IP_PER_HOUR; i += 1) {
      expect(registerRateLimited(ip, 1_000_000 + i * 1000)).toBe(false);
    }
    expect(registerRateLimited(ip, 2_000_000)).toBe(true);
    expect(registerRateLimited(ip, 2_000_000 + 60 * 60 * 1000 + 1)).toBe(false);
  });
});