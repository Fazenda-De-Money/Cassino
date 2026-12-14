// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { InteractionLabClient } from "@/components/interaction-lab/InteractionLabClient";
import { MOTION_DURATION_MS, MOTION_INVENTORY } from "@/lib/motion/tokens";

afterEach(() => {
  cleanup();
});

describe("NobreBet Morphing Sidebar V1 & Interaction Lab", () => {
  it("mantém o budget de duração <= 400ms e inventário completo de 20 conceitos", () => {
    expect(MOTION_DURATION_MS.maxHabitual).toBe(400);
    expect(MOTION_INVENTORY).toHaveLength(20);
  });

  it("renderiza as 3 variações (A, B, C) com indicador SVG único e alterna estados sem fila", () => {
    render(<InteractionLabClient />);
    expect(screen.getByTestId("morphing-sidebar-solid")).toBeTruthy();
    expect(screen.getByTestId("morphing-sidebar-metallic")).toBeTruthy();
    expect(screen.getByTestId("morphing-sidebar-glow")).toBeTruthy();
    expect(screen.getByTestId("morphing-indicator-solid")).toBeTruthy();

    // Cliques rápidos consecutivos
    fireEvent.click(screen.getByTestId("morphing-item-solid-catalog"));
    fireEvent.click(screen.getByTestId("morphing-item-solid-favorites"));
    fireEvent.click(screen.getByTestId("morphing-item-solid-support"));
    expect(screen.getByTestId("morphing-item-solid-support").getAttribute("aria-current")).toBe("page");
    expect(screen.getByTestId("morphing-item-metallic-support").getAttribute("aria-current")).toBe("page");

    // Recolher (248px -> 72px) e expandir
    fireEvent.click(screen.getByTestId("lab-sync-collapse"));
    expect(screen.getByTestId("morphing-sidebar-solid").getAttribute("data-collapsed")).toBe("true");
    expect((screen.getByTestId("morphing-sidebar-solid") as HTMLElement).style.width).toBe("72px");

    fireEvent.click(screen.getByTestId("lab-sync-collapse"));
    expect((screen.getByTestId("morphing-sidebar-solid") as HTMLElement).style.width).toBe("248px");

    // Tema claro + Movimento reduzido
    fireEvent.click(screen.getByTestId("lab-toggle-theme"));
    expect(screen.getByTestId("morphing-sidebar-solid").getAttribute("data-theme")).toBe("light");
    fireEvent.click(screen.getByTestId("lab-toggle-reduced"));
    expect(screen.getByTestId("morphing-sidebar-solid").getAttribute("data-reduced-motion")).toBe("true");
  });

  it("exibe o laboratório de microinterações com Bottom Sheet e Command Palette acessíveis", () => {
    render(<InteractionLabClient />);
    fireEvent.click(screen.getByTestId("lab-tab-micro"));
    expect(screen.getByTestId("microinteractions-showcase")).toBeTruthy();

    fireEvent.click(screen.getByTestId("lab-open-sheet-btn"));
    expect(screen.getByTestId("lab-bottom-sheet")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });

    fireEvent.click(screen.getByTestId("lab-open-palette-btn"));
    expect(screen.getByTestId("lab-command-palette")).toBeTruthy();
  });
});
