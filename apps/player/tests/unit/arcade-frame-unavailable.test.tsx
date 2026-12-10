// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArcadeGameFrame } from "@/components/arcade/ArcadeGameFrame";
import { QuarantinedDemoNotice } from "@/components/portfolio-10d1/QuarantinedDemoNotice";
import { ARCADE_GAMES } from "@/config/arcade-games";
import { PRODUCT_CATALOG_ITEMS } from "@/config/product-catalog";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("from=%2Fcatalog"),
}));

afterEach(() => {
  cleanup();
});

describe("FUNCTIONAL-03 — Reconciliação de jogos bloqueados e quarentenados", () => {
  it("mantém somente os 15 títulos autorizados no catálogo ativo sem arcade/crash", () => {
    expect(PRODUCT_CATALOG_ITEMS).toHaveLength(15);
    expect(PRODUCT_CATALOG_ITEMS.some((i) => i.href.startsWith("/jogos/arcade/"))).toBe(false);
    expect(PRODUCT_CATALOG_ITEMS.some((i) => i.id === "crash" || i.href === "/demos/crash")).toBe(false);
  });

  it("ArcadeGameFrame nunca monta iframe 404 e preserva retorno canônico", () => {
    const sample = ARCADE_GAMES[0]!;
    const { container } = render(<ArcadeGameFrame game={sample} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByTestId("arcade-unavailable-panel").textContent).toContain("indisponível");
    expect(screen.getByTestId("arcade-back-link").getAttribute("href")).toBe("/catalog");
  });

  it("QuarantinedDemoNotice exibe bloqueio limpo sem Banca/Aviador", () => {
    render(<QuarantinedDemoNotice title="Trajetória Crash" />);
    const panelText = screen.getByTestId("quarantined-demo-panel").textContent ?? "";
    expect(panelText).toContain("quarentena");
    expect(panelText).not.toMatch(/Banca|Aviador/i);
    expect(screen.getByTestId("quarantined-back-link").getAttribute("href")).toBe("/catalog");
  });
});
