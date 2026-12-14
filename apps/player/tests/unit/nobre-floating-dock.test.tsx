// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FloatingDockLabClient } from "@/components/floating-dock/FloatingDockLabClient";
import { DOCK_MOTION, NOBRE_DOCK_PRIMARY_ITEMS, NOBRE_DOCK_SECONDARY_ITEMS } from "@/components/floating-dock/dock-motion-config";

afterEach(() => {
  cleanup();
});

describe("Nobre Floating Dock V1 — Lab e 3 Variações (A / B / C)", () => {
  it("mantém os parâmetros de motion dentro do budget <= 400ms e itens canônicos", () => {
    expect(DOCK_MOTION.durationMs.maxHabitual).toBe(400);
    expect(DOCK_MOTION.magnification.baseIconPx).toBe(24);
    expect(DOCK_MOTION.magnification.maxIconPx).toBe(36);
    expect(NOBRE_DOCK_PRIMARY_ITEMS).toHaveLength(5);
    expect(NOBRE_DOCK_SECONDARY_ITEMS.length).toBeGreaterThanOrEqual(8);
  });

  it("renderiza as 3 variações, alterna itens em cliques rápidos e abre/fecha menu expansível com Escape", () => {
    render(<FloatingDockLabClient />);
    expect(screen.getByTestId("nobre-dock-floating-glass")).toBeTruthy();
    fireEvent.click(screen.getByTestId("dock-lab-mode-toggle"));
    expect(screen.getByTestId("nobre-dock-magic-bronze")).toBeTruthy();
    expect(screen.getByTestId("nobre-dock-floating-glass")).toBeTruthy();
    expect(screen.getByTestId("nobre-dock-nobre-hybrid")).toBeTruthy();

    // Cliques rápidos consecutivos na Variação C (Principal)
    fireEvent.click(screen.getByTestId("dock-item-nobre-hybrid-catalog"));
    fireEvent.click(screen.getByTestId("dock-item-nobre-hybrid-search"));
    fireEvent.click(screen.getByTestId("dock-item-nobre-hybrid-support"));
    expect(screen.getByTestId("dock-item-nobre-hybrid-support").getAttribute("aria-current")).toBe("page");
    expect(screen.getByTestId("dock-active-indicator-nobre-hybrid")).toBeTruthy();

    // Menu expansível "Mais" + fechamento por Escape
    fireEvent.click(screen.getByTestId("dock-item-nobre-hybrid-more"));
    expect(screen.getByTestId("dock-expandable-menu-nobre-hybrid")).toBeTruthy();
    expect(screen.getByTestId("dock-more-nobre-hybrid-security")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });

    // Tema claro e Movimento reduzido
    fireEvent.click(screen.getByTestId("dock-lab-theme-toggle"));
    expect(screen.getByTestId("nobre-dock-nobre-hybrid").getAttribute("data-theme")).toBe("light");
    fireEvent.click(screen.getByTestId("dock-lab-reduced-toggle"));
    expect(screen.getByTestId("nobre-dock-nobre-hybrid").getAttribute("data-reduced-motion")).toBe("true");
  });
});
