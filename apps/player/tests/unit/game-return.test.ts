import { describe, expect, it } from "vitest";
import { GAME_RETURN_FALLBACK, gameHref, resolveGameReturn } from "@/lib/navigation/game-return";

describe("resolveGameReturn", () => {
  it("aceita rotas internas preservando categoria e busca", () => {
    expect(resolveGameReturn("/catalog?cat=slots&q=touro")).toBe("/catalog?cat=slots&q=touro");
    expect(resolveGameReturn("/favorites")).toBe("/favorites");
    expect(resolveGameReturn("/")).toBe("/");
  });

  it.each([
    [null],
    [""],
    ["https://evil.example/"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["/login?next=/x"],
    ["/api/wallet"],
    ["/demos/mines"],
    ["/jogos/aviador-esmeralda"],
    ["/simulation/dice"],
    ["/design-lab"],
    ["/mobile-shell-preview/game-lab-13d2"],
    ["/auth-preview"],
    ["/favorites\u0000x"],
  ])("recusa %j e volta ao catálogo", (raw) => {
    expect(resolveGameReturn(raw)).toBe(GAME_RETURN_FALLBACK);
  });

  it("resolve rotas legadas para seus destinos canônicos equivalentes", () => {
    expect(resolveGameReturn("/profile")).toBe("/account/profile");
    expect(resolveGameReturn("/settings")).toBe("/account/preferences");
    expect(resolveGameReturn("/history?page=2")).toBe("/account/history?page=2");
  });
});

describe("gameHref", () => {
  it("anexa from codificado", () => {
    expect(gameHref("/demos/mines", "/catalog?cat=outros")).toBe("/demos/mines?from=%2Fcatalog%3Fcat%3Doutros");
  });
  it("não anexa from inválido", () => {
    expect(gameHref("/demos/mines", "https://evil.example")).toBe("/demos/mines");
  });
});

describe("resolveGameReturn com fallback próprio", () => {
  it("usa o fallback informado quando o destino é inválido", () => {
    expect(resolveGameReturn("https://evil.example", "/")).toBe("/");
    expect(resolveGameReturn("/wallet/deposit", "/")).toBe("/");
    expect(resolveGameReturn("/catalog?cat=slots", "/")).toBe("/catalog?cat=slots");
  });
});
